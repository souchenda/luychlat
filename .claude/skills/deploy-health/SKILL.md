---
name: deploy-health
description: Mandatory post-deploy health check for App Luy Chlat (founder, 20/10/2026) — wait for the commit to go live, then check the container, /api/health, AUTOBOK, the webhook, the migration, the dispatchers and resources. Use right after a push reaches production or when production looks wrong.
---

# Post-deploy health check

Read-only over `ssh luychlat-prod`; never secrets, never personal rows.

1. **Wait until live:** watch `/var/log/luysmart-deploy.log` for the pushed commit (a Monitor until-loop, not sleep).
   A build failure there means the old version stayed live — read the failing test and report.
2. **Slot and container:** `cat /opt/luysmart/deploy/run/active-slot`, `docker ps` — healthy, fresh.
3. **App:** `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:<3000|3001>/api/health` → 200.
4. **AUTOBOK:** `systemctl is-active autobok` → active.
5. **Webhook:** `getWebhookInfo` from the server (token stays there) — pending 0, no last error.
6. **Migration:** the new migration's object exists (catalog query) — e.g. a constraint, function or column.
7. **Dispatchers:** the active container's logs since the switch — schedulers tick; dispatchers log real chat counts.
8. **Errors and resources:** `docker logs --since 10m <active> 2>&1 | grep -i error`, `df -h /`, `free -m`.
9. **Report:** PushNotification + Khmer reply with the one health line
   (`🟢 System Health: 100% Healthy (Disk: …GB free, RAM: …%, Webhook: OK)` or 🟠 + what needs a look).
