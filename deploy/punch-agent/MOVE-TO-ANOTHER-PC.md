# Moving the attendance poller to a third PC

The poller reads the attendance terminal on the office network and sends new punches to the online app.
It stays on the present office PC until you do the steps below. Run it on **one PC only**.

## What the new PC needs
- The same office network as the terminal (`192.168.1.201`, port 4370).
- Windows, and Node.js 20 or later (nodejs.org).
- This whole folder (`deploy\punch-agent`), including `agent.env` (it holds a key: carry it privately) and
  `agent.state.json` (remembers what was already sent).

Docker, the database and the rest of the project are **not** needed.

## Steps
1. Copy this folder to the new PC, for example to `C:\ClusterHR\punch-agent`.
2. On the **old** PC, open PowerShell as Administrator and stop it:

```powershell
powershell -ExecutionPolicy Bypass -File D:\AI\globalerp\deploy\punch-agent\install-agent.ps1 -Remove
```

3. Copy `agent.state.json` across once more, so the new PC starts exactly where the old one stopped.
4. On the **new** PC, open PowerShell as Administrator:

```powershell
powershell -ExecutionPolicy Bypass -File C:\ClusterHR\punch-agent\install-agent.ps1
```

5. Check `agent.log` in the folder: within a few minutes of someone punching it should say `sent 1 new punches`.

If it cannot reach the terminal, check from the new PC:

```powershell
Test-NetConnection 192.168.1.201 -Port 4370
```

Turn off sleep on that PC, or punches wait until it wakes.
