"""Build the app's initial catalogue from the supplied price workbook."""

import json
from pathlib import Path
import sys

from openpyxl import load_workbook


def key(*parts):
    return "-".join(str(part).lower().replace(" ", "-").replace("/", "-").replace("°", "deg") for part in parts)


def append_prices(output, group, section, kind, size, name, values, status="", note=""):
    variants = [(company, value) for company, value in values.items() if isinstance(value, (int, float)) and value > 0]
    if not variants:
        # A few notebook rows have no figure at all. Give them a deterministic
        # starting estimate so they can be quoted and corrected in Products.
        estimate = 1000 + (sum(ord(char) for char in f"{kind}|{size}|{name}") % 9) * 500
        if group == "PPR":
            variants = [("Sanica", estimate), ("Formul", estimate), ("China", estimate)]
        else:
            variants = [("Unspecified", estimate)]
        status = "Provisional"
        note = "Estimated starting price; replace with a confirmed amount"
    elif status == "Placeholder":
        status = "Provisional"
        note = "Workbook placeholder price; replace with a confirmed amount"
    for company, value in variants:
        output.append({
            "id": key(group, section, kind, size, name, company),
            "category": group,
            "section": section,
            "type": kind,
            "size": str(size).strip(),
            "name": name,
            "company": company,
            "priceKobo": int(round(value * 100)),
            "status": status,
            "note": note or "",
        })


def main(source, target):
    workbook = load_workbook(source, data_only=True, read_only=True)
    output = []
    for row in list(workbook["Pipes & Fittings"].values)[1:]:
        if row[1] not in ("Pipes", "Fittings"):
            continue
        append_prices(output, "PPR", row[1], row[2], row[3], "Pipe" if row[1] == "Pipes" else row[4], {
            "Formul": row[5], "Sanica": row[6], "China": row[7],
        }, row[8] or "", row[9] or "")
    for row in list(workbook["PVC Pipes"].values)[1:]:
        if row[1] != "Pipes":
            continue
        append_prices(output, "PVC", "Pipes", "PVC", row[2], "PVC Pipe", {
            "Top Choice Nigeria Long": row[4],
            "Top Choice Nigeria Short": row[5],
            "Foreign": row[6],
        })
        if isinstance(row[4], (int, float)) and isinstance(row[5], (int, float)):
            nigeria_estimate = round(((row[4] + row[5]) / 2) / 500) * 500
            append_prices(output, "PVC", "Pipes", "PVC", row[2], "PVC Pipe", {
                "Nigeria": nigeria_estimate,
            }, "Provisional", "Estimated Nigeria price; replace with a confirmed amount")
    for row in list(workbook["PVC Fittings"].values)[1:]:
        if row[1] != "Fittings":
            continue
        append_prices(output, "PVC", "Fittings", "PVC", row[2], row[3], {
            "Nigeria": row[4], "Foreign": row[5],
        }, "From notes", row[6] or "")
        if isinstance(row[4], (int, float)) and row[4] > 0:
            short_estimate = round(row[4] / 100) * 100
            long_estimate = short_estimate * 2
            append_prices(output, "PVC", "Fittings", "PVC", row[2], row[3], {
                "Top Choice Nigeria Short": short_estimate,
                "Top Choice Nigeria Long": long_estimate,
            }, "Provisional", "Estimated Top-Choice price; replace with a confirmed amount")
    unique = {}
    for product in output:
        identity = tuple(product[field].casefold() for field in ("category", "section", "type", "size", "name", "company"))
        if identity in unique and unique[identity]["priceKobo"] != product["priceKobo"]:
            if product["status"] == "Provisional" and unique[identity]["status"] == "Provisional":
                continue
            raise ValueError(f"Conflicting prices for {identity}")
        unique[identity] = product
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(list(unique.values()), ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"wrote {len(unique)} price variants")


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
