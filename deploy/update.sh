#!/bin/bash
# Run this on the VPS to update after you push code changes
# bash deploy/update.sh

set -e
echo "Updating NeoQuant..."

# Rebuild frontend
sudo -u neoquant bash << 'NODEEOF'
cd /home/neoquant/neoquant/frontend
npm install
npm run build
NODEEOF

cp -r /home/neoquant/neoquant/frontend/dist/* /var/www/neoquant/
chown -R www-data:www-data /var/www/neoquant

# Restart FastAPI
systemctl restart neoquant

echo "Done. App updated at http://$(curl -s ifconfig.me 2>/dev/null)"
