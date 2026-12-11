-- XXTouch (TouchSprite/XXTouch Elite style) HTTP API port per device. Default 46952.
ALTER TABLE devices ADD COLUMN IF NOT EXISTS api_port INT NOT NULL DEFAULT 46952;
-- Cache a few read-only hardware facts fetched from the device on connect.
ALTER TABLE devices ADD COLUMN IF NOT EXISTS screen_w INT;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS screen_h INT;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS battery INT;
