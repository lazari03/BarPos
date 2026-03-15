#!/bin/bash
cd "$(dirname "$0")"
echo "Starting Bar POS..."
echo "Open http://localhost:3000 in your browser"
echo ""
node src/server.js
