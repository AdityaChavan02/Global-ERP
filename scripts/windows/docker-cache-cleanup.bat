@echo off
docker builder prune -af --filter "until=48h"
docker image prune -af
