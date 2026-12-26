#!/bin/bash
# Run on the Pi: sudo bash install.sh   (safe to run again; never touches the saved accounts)
set -e
cd "$(dirname "$0")"
id protolab >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin protolab
install -D -m 644 accounts.py /opt/protolab/accounts.py
[ -f /etc/protolab.env ] || install -m 600 protolab.env.example /etc/protolab.env
install -m 644 protolab-accounts.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable protolab-accounts
systemctl restart protolab-accounts
sleep 2
curl -fsS http://127.0.0.1:8098/config && echo " running"
