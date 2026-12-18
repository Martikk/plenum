#!/bin/sh
set -eu
# Start the frontend without NEXT_PUBLIC_API_URL on port 3127 first.
node e2e/dispatch-scroll-local.js
node e2e/project-operations-local.js
node e2e/office-local.js

node e2e/profit-local.js
node e2e/connected-local.js
node e2e/ledger-local.js
node e2e/detailed-local.js
node e2e/advice-local.js
node e2e/preview-local.js
