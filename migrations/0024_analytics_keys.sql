ALTER TABLE integration_keys ADD COLUMN analytics_only INTEGER NOT NULL DEFAULT 0 CHECK(analytics_only IN (0,1));
