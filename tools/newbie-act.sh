#!/bin/bash
# tools/newbie-act.sh PORT 'JSON'  ('{}' = just look)
curl -s -m 400 -X POST "localhost:$1/act" -d "${2:-{\}}"; echo
