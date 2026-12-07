-- Daily mean temperature per city for March 2026.
SELECT city,
       date_trunc('day', recorded_at) AS day,
       round(avg(temperature_c), 1)   AS mean_c
FROM readings
WHERE recorded_at >= DATE '2026-03-01'
  AND recorded_at <  DATE '2026-04-01'
GROUP BY city, day
ORDER BY city, day;
