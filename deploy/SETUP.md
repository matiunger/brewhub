# BrewHub — production setup (one time)

Stack: `brewhub.poinglabs.com` → Cloudflare (proxy + Access) → nginx (VPS) → `next start` on `127.0.0.1:3004` (pm2 `brewhub`, `ecosystem.config.js`).
Login is Cloudflare Access; `src/proxy.ts` rejects any request without a valid Access JWT (so hitting the VPS IP directly doesn't bypass it).
Deploy is the same as the other sites: push to `main` → GitHub Actions (Tailscale + rsync to `/var/www/brewhub/prod`) → `scripts/deploy.sh` on the server.

## 1. Cloudflare ✅

- DNS `A brewhub → 138.199.207.202`, Proxied. SSL/TLS: Full (strict).
- Zero Trust → Access controls → Applications → `BrewHub` (self-hosted, `brewhub.poinglabs.com`), policy `Only me`.
- Team domain: `https://poinglabs.cloudflareaccess.com` · AUD: in the app overview.
- Second app `BrewHub ACME`: same hostname, path `.well-known/acme-challenge/*`, policy **Bypass / Everyone**.
  Without it Access answers Let's Encrypt with its login page and certbot (and renewals) fail.

## 2. GitHub secrets

Same 5 secrets as the other repos (brewtaste, delta-levels): `SERVER_IP`, `SERVER_USER`, `SSH_PRIVATE_KEY`, `TAILSCALE_OAUTH_CLIENT_ID`, `TAILSCALE_OAUTH_SECRET`.

```bash
gh secret set SERVER_IP          # paste value
gh secret set SERVER_USER        # deployer
gh secret set SSH_PRIVATE_KEY < path/to/deploy_key
gh secret set TAILSCALE_OAUTH_CLIENT_ID
gh secret set TAILSCALE_OAUTH_SECRET
```

## 3. VPS — folders and .env (before the first push)

```bash
sudo mkdir -p /var/www/brewhub/prod && sudo chown -R deployer:deployer /var/www/brewhub
mkdir -p ~/brewhub-data ~/backups/brewhub

cat > /var/www/brewhub/prod/.env <<'EOF'
DATABASE_URL="file:/home/deployer/brewhub-data/brewhub.db"
CF_ACCESS_TEAM_DOMAIN="https://poinglabs.cloudflareaccess.com"
CF_ACCESS_AUD="<aud tag>"
CF_ACCESS_EMAILS="<your email>"
EOF
chmod 600 /var/www/brewhub/prod/.env
```

Copy the current DB from your Mac (once):

```bash
sqlite3 prisma/dev.db ".backup /tmp/brewhub.db" && scp /tmp/brewhub.db mungervps:~/brewhub-data/brewhub.db
```

Then push to `main` (or Actions → Deploy to Server → Run workflow). Check on the VPS:

```bash
pm2 list | grep brewhub
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:3004/   # expect 403 (no Access JWT)
```

## 4. VPS — nginx + TLS

```bash
# Cloudflare-only allow-list snippet
{ for ip in $(curl -s https://www.cloudflare.com/ips-v4) $(curl -s https://www.cloudflare.com/ips-v6); do echo "allow $ip;"; done; echo "deny all;"; } \
  | sudo tee /etc/nginx/snippets/cloudflare-only.conf

sudo cp /var/www/brewhub/prod/deploy/nginx-brewhub.conf /etc/nginx/sites-available/brewhub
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

- Deploy: `git push` to `main`.
- Wiki edits made in the app: `npm run wiki:pull:prod` → review `git diff wiki/` → commit → push.
- Check: phone/browser → `https://brewhub.poinglabs.com` → Cloudflare login → app.
