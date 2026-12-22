# Backend implementation request: rule-based condition monitoring

Build production condition-monitoring APIs for the Devices screen. Source data is Silver `motor.measurements` and `pump.measurements`. Keep ML out of this service. The frontend currently reads `/api/v1/ops/silver/series?asset_uuid=...&from=...&to=...&max_points_per_sensor=300`; that endpoint returns chart samples but does not supply validated monitoring results.

## Identity and inventory

1. Resolve the hierarchy asset UUID to Silver `asset_id` and `model_id`. Do not assume they are identical. Resolve `sensor_id` to display name, measurement type, location, unit, and asset association.
2. Add `GET /api/v1/condition/assets?search=&type=motor|pump` returning asset UUID, Silver asset ID, model ID, name, device type, sensor count, last good measurement time, and current condition.
3. Add `GET /api/v1/condition/assets/{asset_uuid}/availability` returning earliest and latest Silver measurement timestamps, available measurement types, units, sensor IDs, locations, quality distribution, and sampling interval estimates. The UI will use this to set valid date ranges and explain missing data.

## Historical and live views

4. Add `GET /api/v1/condition/assets/{asset_uuid}/overview?from=<ISO UTC>&to=<ISO UTC>` returning selected range, evaluated at, overall condition (`normal|warning|critical|no_data|insufficient_data`), data coverage, last measurement time, per-sensor summaries, and explainable findings. Use `measurement_timestamp` for the range. Only acceptable `data_quality` and numeric `value_number` participate in calculations. Return excluded sample counts and reasons.
5. Add `GET /api/v1/condition/assets/{asset_uuid}/signals/{sensor_id}?from=&to=&max_points=...` returning chart points `{time,value,quality}`, measurement type, unit, location, full-resolution sample count, `truncated`, and aggregation method. Calculate findings on the full-resolution data before any display downsampling. Preserve spikes and limit crossings when downsampling.
6. Support a live view via a server-sent event/WebSocket stream or a documented polling contract. Include an event ID or monotonically increasing watermark, measurement timestamp, ingestion timestamp, and current rule result. Historical and live results must agree after ingestion. The frontend currently polls the latest one-hour Silver window every 15 seconds; this can remain as a fallback.

## Rule configuration and evaluation

7. Persist versioned, effective-dated rules per model/asset/sensor role and measurement location. Include unit, warning/critical direction and limits, minimum samples, persistence duration, hysteresis/clear conditions, source (`OEM`, engineering standard, validated asset behavior), author, and approval status. Never ship the frontend's illustrative 2.8/5.6 mm/s or 75/90°C values as production rules.
8. Implement static limits, rolling trend/change rules, and optional statistical baseline rules based only on verified healthy intervals. For trends, account for irregular sampling, missing data, startup/shutdown periods, and operating context where available. Return the exact evidence and rule version for every finding.
9. Aggregate status: critical finding wins, then warning. Return normal only when the configured required channels have sufficient fresh good-quality data. Missing/stale channels must produce `no_data` or `insufficient_data`, not healthy.
10. For pumps, allow explicit cross-signal rules such as flow/pressure relationships only when both measurements exist and can be time aligned. Overall RMS vibration can be trended; do not generate frequency spectra from low-rate RMS Silver rows. Add waveform/spectral endpoints only if high-frequency waveform or edge-computed spectrum data exists.

## Suggested response shape

```json
{
  "asset_uuid": "...",
  "silver_asset_id": "pump_01",
  "from": "2026-12-01T00:00:00Z",
  "to": "2026-12-02T00:00:00Z",
  "evaluated_at": "2026-12-02T00:00:05Z",
  "condition": "warning",
  "coverage": { "required_channels": 3, "reporting_channels": 3, "good_samples": 8640, "excluded_samples": 12 },
  "signals": [{ "sensor_id": "...", "measurement_type": "Temperature", "location": "Bearing", "unit": "°C", "latest_value": 78.1, "latest_at": "...", "condition": "warning", "trend_change": 5.3 }],
  "findings": [{ "id": "...", "severity": "warning", "method": "threshold", "sensor_id": "...", "title": "Bearing temperature above warning limit", "observed_value": 78.1, "limit": 75, "unit": "°C", "first_observed_at": "...", "last_observed_at": "...", "duration_seconds": 480, "sample_count": 8, "rule_id": "...", "rule_version": 3 }]
}
```

Return stable ordering, pagination where needed, UTC timestamps, explicit units, and clear errors for unknown assets or ranges. Provide example responses with normal, warning, critical, stale, and insufficient-data cases.
