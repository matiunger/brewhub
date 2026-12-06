# BrewHub — production setup (one time)

Stack: `brewhub.poinglabs.com` → Cloudflare (proxy + Access) → nginx (VPS) → `next start` on `127.0.0.1:3004` (pm2 `brewhub`).
Login is Cloudflare Access; `src/proxy.ts` rejects any request without a valid Access JWT (so hitting the VPS IP directly doesn't bypass it).

## 1. Cloudflare

1. **Zero Trust → Access → Applications → Add → Self-hosted**
   - Domain: `brewhub.poinglabs.com`
   - Policy: *Allow* · Include → Emails → your email
   - Session duration: 1 month
   - Copy the **Application Audience (AUD) tag**.
2. **Zero Trust → Settings → Custom pages / General**: note your team domain `https://<team>.cloudflareaccess.com`.
3. **DNS**: `A brewhub → <VPS IPv4>`, **Proxied** (orange). SSL/TLS mode: **Full (strict)**.

## 2. VPS — repo access (deploy key)

```bash
ssh-keygen -t ed25519 -N "" -f ~/.ssh/brewhub_deploy -C brewhub-deploy
cat >> ~/.ssh/config <<'EOF'
Host github-brewhub
  HostName github.com
  User git
  IdentityFile ~/.ssh/brewhub_deploy
  IdentitiesOnly yes
EOF
cat ~/.ssh/brewhub_deploy.pub   # → GitHub repo → Settings → Deploy keys (read-only)
```

## 3. VPS — app

```bash
sudo mkdir -p /var/www/brewhub && sudo chown deployer:deployer /var/www/brewhub
git clone git@github-brewhub:matiunger/brewhub.git /var/www/brewhub
mkdir -p ~/brewhub-data ~/backups/brewhub

cat > /var/www/brewhub/.env <<'EOF'
DATABASE_URL="file:/home/deployer/brewhub-data/brewhub.db"
CF_ACCESS_TEAM_DOMAIN="https://<team>.cloudflareaccess.com"
CF_ACCESS_AUD="<aud tag>"
CF_ACCESS_EMAILS="<your email>"
EOF
chmod 600 /var/www/brewhub/.env
```

Copy the current DB from your Mac (once):

```bash
sqlite3 prisma/dev.db ".backup /tmp/brewhub.db" && scp /tmp/brewhub.db mungervps:~/brewhub-data/brewhub.db
```

First deploy (also starts pm2):

```bash
cd /var/www/brewhub && ./scripts/deploy.sh
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3004/   # expect 403 (no Access JWT)
```

## 4. VPS — nginx + TLS

```bash
# Cloudflare-only allow-list snippet
{ for ip in $(curl -s https://www.cloudflare.com/ips-v4) $(curl -s https://www.cloudflare.com/ips-v6); do echo "allow $ip;"; done; echo "deny all;"; } \
  | sudo tee /etc/nginx/snippets/cloudflare-only.conf

sudo cp /var/www/brewhub/deploy/nginx-brewhub.conf /etc/nginx/sites-available/brewhub
sudo ln -s /etc/nginx/sites-available/brewhub /etc/nginx/sites-enabled/brewhub
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d brewhub.poinglabs.com
```

## 5. Daily backup (cron)

```bash
crontab -e
# 0 4 * * * sqlite3 /home/deployer/brewhub-data/brewhub.db ".backup /home/deployer/backups/brewhub/daily-$(date +\%F).db" && find /home/deployer/backups/brewhub -name 'daily-*.db' -mtime +14 -delete
```

## Day to day

- Deploy: `git push` then `npm run deploy` (from your Mac).
- Wiki edits made in the app: `npm run wiki:pull:prod` → review `git diff wiki/` → commit → deploy.
- Check: phone/browser → `https://brewhub.poinglabs.com` → Cloudflare login → app.
