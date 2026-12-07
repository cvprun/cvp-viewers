"""Summarise the temperature table that sits next to this file."""

import csv
from statistics import mean


def summarise(path: str) -> dict[str, float]:
    with open(path, newline="") as handle:
        rows = list(csv.DictReader(handle))
    temps = [float(row["temperature_c"]) for row in rows]
    return {"rows": len(rows), "mean": mean(temps), "max": max(temps)}


if __name__ == "__main__":
    print(summarise("table.csv"))
