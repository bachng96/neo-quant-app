#!/bin/bash
# NeoQuant — Hetzner VPS Setup Script
# Run as root on a fresh Ubuntu 22.04 server:
#   bash deploy/setup.sh
#
# What this does:
#   1. Creates a dedicated 'neoquant' user
#   2. Installs Python 3.11, Node 20, Nginx
#   3. Installs all dependencies
#   4. Builds the React frontend
#   5. Sets up systemd service for FastAPI
#   6. Configures Nginx as reverse proxy
#   7. Opens firewall ports 80 and 22

set -e  # stop on any error

echo "======================================"
echo "  NeoQuant VPS Setup — starting..."
echo "======================================"

# ── 1. System update ──────────────────────────────────────────────────────────
apt-get update -y && apt-get upgrade -y

# ── 2. Install dependencies ───────────────────────────────────────────────────
apt-get install -y python3.11 python3.11-pip python3.11-venv nginx ufw git curl

# Node 20 via NodeSource
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

echo "Node: $(node --version), npm: $(npm --version), Python: $(python3.11 --version)"

# ── 3. Create dedicated user ──────────────────────────────────────────────────
if ! id "neoquant" &>/dev/null; then
    useradd -m -s /bin/bash neoquant
    echo "Created user: neoquant"
fi

# ── 4. Copy project to server ─────────────────────────────────────────────────
mkdir -p /home/neoquant/neoquant
cp -r . /home/neoquant/neoquant/
chown -R neoquant:neoquant /home/neoquant/neoquant

# ── 5. Python virtual environment + dependencies ──────────────────────────────
echo "Installing Python dependencies..."
sudo -u neoquant bash << 'PYEOF'
cd /home/neoquant/neoquant/proxy
python3.11 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
echo "Python deps installed"
PYEOF

# Copy env file if it doesn't exist
if [ ! -f /home/neoquant/neoquant/proxy/.env ]; then
    cp /home/neoquant/neoquant/proxy/.env.example /home/neoquant/neoquant/proxy/.env
    echo "Created .env from example — edit it: nano /home/neoquant/neoquant/proxy/.env"
fi

# ── 6. Build React frontend ───────────────────────────────────────────────────
echo "Building React frontend..."
sudo -u neoquant bash << 'NODEEOF'
cd /home/neoquant/neoquant/frontend
npm install
npm run build
echo "Frontend built"
NODEEOF

# Deploy built files to Nginx root
mkdir -p /var/www/neoquant
cp -r /home/neoquant/neoquant/frontend/dist/* /var/www/neoquant/
chown -R www-data:www-data /var/www/neoquant

# ── 7. systemd service ────────────────────────────────────────────────────────
echo "Setting up systemd service..."

# Update ExecStart to use the venv
cat > /etc/systemd/system/neoquant.service << 'SVCEOF'
[Unit]
Description=NeoQuant FastAPI Proxy
After=network.target

[Service]
Type=simple
User=neoquant
WorkingDirectory=/home/neoquant/neoquant/proxy
ExecStart=/home/neoquant/neoquant/proxy/.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000 --workers 2
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
SVCEOF

systemctl daemon-reload
systemctl enable neoquant
systemctl start neoquant

echo "FastAPI service status:"
systemctl status neoquant --no-pager

# ── 8. Nginx config ───────────────────────────────────────────────────────────
echo "Configuring Nginx..."
cp /home/neoquant/neoquant/deploy/nginx.conf /etc/nginx/sites-available/neoquant
ln -sf /etc/nginx/sites-available/neoquant /etc/nginx/sites-enabled/neoquant
rm -f /etc/nginx/sites-enabled/default

nginx -t && systemctl reload nginx
systemctl enable nginx

# ── 9. Firewall ───────────────────────────────────────────────────────────────
ufw allow ssh
ufw allow http
ufw allow https
ufw --force enable

# ── Done ──────────────────────────────────────────────────────────────────────
SERVER_IP=$(curl -s ifconfig.me 2>/dev/null || echo "your-server-ip")

echo ""
echo "======================================"
echo "  Setup complete!"
echo "======================================"
echo ""
echo "  Your app: http://${SERVER_IP}"
echo "  API docs: http://${SERVER_IP}/api/docs"
echo "  Health:   http://${SERVER_IP}/health"
echo ""
echo "  To check proxy logs:"
echo "    journalctl -u neoquant -f"
echo ""
echo "  To update the app after code changes:"
echo "    bash deploy/update.sh"
echo ""
