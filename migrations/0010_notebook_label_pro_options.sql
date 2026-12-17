ALTER TABLE notebook_label_settings ADD COLUMN default_font_style TEXT NOT NULL DEFAULT 'STANDARD_SANS';

ALTER TABLE notebook_label_settings ADD COLUMN show_qr_badge INTEGER NOT NULL DEFAULT 0;

ALTER TABLE notebook_label_settings ADD COLUMN offset_x_mm REAL NOT NULL DEFAULT 0;

ALTER TABLE notebook_label_settings ADD COLUMN offset_y_mm REAL NOT NULL DEFAULT 0;
