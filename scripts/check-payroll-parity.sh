#!/bin/sh
# The salary calculators exist twice (server and browser). They must be identical apart from the first comment line.
# Run before every release: sh scripts/check-payroll-parity.sh
status=0
for f in ctcCalculator payslipCalculator pfRule; do
  if diff -q "$(dirname "$0")/../Frontend/src/app/utils/$f.ts" "$(mktemp)" >/dev/null 2>&1; then :; fi
  tail -n +2 "$(dirname "$0")/../rag_backend/src/utils/payroll/$f.ts" | diff -q - "$(dirname "$0")/../Frontend/src/app/utils/$f.ts" >/dev/null \
    && echo "OK   $f" || { echo "DIFF $f"; status=1; }
done
exit $status
