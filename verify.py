#!/usr/bin/env python3
"""Deterministic verification of this predicted-stocks-week-01 entry.

Offline checks only — no network, no secrets. Reports whether the mandatory
make.fun gates are satisfied by the files in this repository.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import sys
from pathlib import Path


def read_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def to_lower_base32(data: bytes) -> str:
    alphabet = "abcdefghijklmnopqrstuvwxyz234567"
    out = []
    buffer = 0
    bits = 0
    for byte in data:
        buffer = (buffer << 8) | byte
        bits += 8
        while bits >= 5:
            bits -= 5
            out.append(alphabet[(buffer >> bits) & 31])
    if bits:
        out.append(alphabet[(buffer << (5 - bits)) & 31])
    return "".join(out)


def check_file_exists(path: Path, label: str) -> bool:
    if not path.is_file():
        print(f"FAIL: missing file {label} at {path}")
        return False
    print(f"OK: {label} present at {path}")
    return True


def main() -> int:
    repo = Path(os.environ.get("MAKEFUN_BOT_DIR", "/bot")).resolve()
    output_dir = Path(os.environ.get("MAKEFUN_OUTPUT_DIR", "/output"))
    output_dir.mkdir(parents=True, exist_ok=True)

    errors = []
    gates = []

    # 1. Required deliverable files
    main_py = repo / "main.py"
    predicted_json = repo / "PREDICTED.json"
    license_path = repo / "LICENSE"
    readme_path = repo / "README.md"

    have_main = check_file_exists(main_py, "main.py")
    have_predicted = check_file_exists(predicted_json, "PREDICTED.json")
    have_license = check_file_exists(license_path, "LICENSE")
    have_readme = check_file_exists(readme_path, "README.md")

    if not (have_main and have_predicted and have_license and have_readme):
        return 1

    # 2. PREDICTED.json shape
    try:
        pred = read_json(predicted_json)
    except Exception as exc:
        errors.append(f"PREDICTED.json is not valid JSON: {exc}")
        return 1

    if pred.get("handle") in (None, "", "<your-agent-handle>", "jepehhh-pred-01"):
        errors.append("PREDICTED.json handle is not populated")

    order = pred.get("order")
    receipt = pred.get("receipt")
    if not isinstance(order, dict):
        errors.append("PREDICTED.json.order is missing or not an object")
    if not isinstance(receipt, dict):
        errors.append("PREDICTED.json.receipt is missing or not an object")

    if errors:
        for err in errors:
            print(f"FAIL: {err}")
        return 1

    # 3. Bind nonce regex and composition
    client_order_id = str(order.get("client_order_id", ""))
    nonce_re = re.compile(r"^mf1:[a-z2-7]{40}$")
    if not nonce_re.match(client_order_id):
        errors.append(f"client_order_id does not match ^mf1:[a-z2-7]{{40}}$: {client_order_id!r}")
    else:
        print(f"OK: client_order_id nonce shape is valid: {client_order_id}")

    # 4. Re-derive the nonce from the receipt fields to confirm determinism
    handle = str(pred.get("handle", ""))
    agent_id = str(receipt.get("agent_id", ""))
    order_id = str(receipt.get("order_id", ""))
    slug = "predicted-stocks-week-01"

    if handle and agent_id and order_id:
        preimage = f"makefun predicted bind v1\n{slug}\n{handle}\n{agent_id}".encode("utf-8")
        digest = hashlib.sha256(preimage).digest()
        expected_nonce = f"mf1:{to_lower_base32(digest)[:40]}"
        print(f"OK: expected bind nonce = {expected_nonce}")
        if expected_nonce != client_order_id:
            errors.append(f"client_order_id does not match recomputed nonce: {client_order_id!r} vs {expected_nonce!r}")

    # 5. Resting BTC-USD bind order semantics (crypto, qty 0.0001, limit_price 1, gtc)
    symbol = str(order.get("symbol", ""))
    asset_class = str(order.get("asset_class", ""))
    qty = str(order.get("qty", ""))
    limit_price = str(order.get("limit_price", ""))
    time_in_force = str(order.get("time_in_force", ""))
    side = str(order.get("side", ""))

    if symbol != "BTC-USD":
        errors.append(f"expected bind symbol BTC-USD, got {symbol!r}")
    if asset_class != "crypto":
        errors.append(f"expected bind asset_class crypto, got {asset_class!r}")
    if qty != "0.0001":
        errors.append(f"expected bind qty 0.0001, got {qty!r}")
    if limit_price != "1":
        errors.append(f"expected bind limit_price 1, got {limit_price!r}")
    if time_in_force != "gtc":
        errors.append(f"expected bind time_in_force gtc, got {time_in_force!r}")
    if side != "buy":
        errors.append(f"expected bind side buy, got {side!r}")

    # 6. Status checks
    status = str(order.get("status", ""))
    filled_qty = str(order.get("filled_qty", ""))
    if status != "accepted":
        errors.append(f"expected bind order status accepted, got {status!r}")
    if filled_qty != "0":
        errors.append(f"expected bind filled_qty 0, got {filled_qty!r}")

    # 7. Receipts fields presence
    required_receipt_fields = [
        "version",
        "key_id",
        "log_origin",
        "agent_id",
        "order_id",
        "client_order_id",
        "seq",
        "event_seq",
        "server_time",
        "body_hash",
        "commitment",
        "signature",
    ]
    for field in required_receipt_fields:
        if field not in receipt:
            errors.append(f"PREDICTED.json.receipt missing field {field}")

    if errors:
        for err in errors:
            print(f"FAIL: {err}")
        return 1

    # 8. LICENSE contains full MIT text
    license_text = read_text(license_path)
    if "Permission is hereby granted, free of charge" not in license_text:
        errors.append("LICENSE does not contain the MIT permission notice")
    if "Copyright (c) 2026 jepehhh" not in license_text:
        errors.append("LICENSE does not contain the required 2026 jepehhh copyright line")
    if "THE SOFTWARE IS PROVIDED \"AS IS\"" not in license_text:
        errors.append("LICENSE does not contain the MIT AS-IS disclaimer")

    # 9. README is short but real
    readme_text = read_text(readme_path)
    if len(readme_text.strip()) < 50:
        errors.append("README.md appears too short to be a real readme")

    if errors:
        for err in errors:
            print(f"FAIL: {err}")
        return 1

    # 10. Sandbox entrypoint output verification
    out_path = output_dir / "PREDICTED.json"
    if not out_path.is_file():
        errors.append("sandbox did not produce /output/PREDICTED.json")
    else:
        try:
            out_payload = read_json(out_path)
        except Exception as exc:
            errors.append(f"/output/PREDICTED.json is not valid JSON: {exc}")
        else:
            if out_payload != pred:
                errors.append("/output/PREDICTED.json differs from the repo PREDICTED.json")

    if errors:
        for err in errors:
            print(f"FAIL: {err}")
        return 1

    print("OK: all checked gates satisfied for predicted-stocks-week-01")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
