-- 流动性数据标准：独立于资本充足率的 data_standard 文档，规范保持一致。
-- 幂等迁移：新库先建表/加列；已有 STD_ 编码统一改为 LQ_ 前缀。

CREATE TABLE IF NOT EXISTS liquidity_data_standard (
  id VARCHAR(180) NOT NULL PRIMARY KEY,
  jurisdiction CHAR(2) NOT NULL,
  rule_version VARCHAR(40) NOT NULL,
  standard_code VARCHAR(64) NOT NULL,
  name VARCHAR(64) NOT NULL DEFAULT '',
  label VARCHAR(128) NOT NULL,
  label_en VARCHAR(128) NOT NULL DEFAULT '',
  data_type VARCHAR(24) NOT NULL DEFAULT 'STRING',
  value_type VARCHAR(24) NOT NULL DEFAULT 'FREE_TEXT',
  dictionary VARCHAR(64) NOT NULL DEFAULT '',
  options_json JSON NULL,
  unit VARCHAR(24) NOT NULL DEFAULT '',
  precision_digits INT NULL,
  nullable TINYINT NULL,
  missing_policy VARCHAR(24) NOT NULL DEFAULT 'manual_review',
  description VARCHAR(500) NOT NULL DEFAULT '',
  aliases_json JSON NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE',
  sort_order INT NOT NULL DEFAULT 0,
  updated_at VARCHAR(32) NOT NULL DEFAULT '',
  UNIQUE KEY uk_liquidity_data_standard (jurisdiction, rule_version, standard_code),
  KEY idx_liquidity_data_standard_status (jurisdiction, rule_version, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @has_column := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_product_field'
     AND COLUMN_NAME = 'standard_code'
);
SET @sql := IF(@has_column = 0,
  'ALTER TABLE liquidity_product_field ADD COLUMN standard_code VARCHAR(64) NOT NULL DEFAULT '''' AFTER dictionary',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_index := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'liquidity_product_field'
     AND INDEX_NAME = 'idx_liquidity_field_standard'
);
SET @sql := IF(@has_index = 0,
  'ALTER TABLE liquidity_product_field ADD KEY idx_liquidity_field_standard (jurisdiction, rule_version, standard_code)',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 标准编码统一 LQ_ 前缀；字段绑定同步改名，避免悬空引用。
UPDATE liquidity_data_standard
   SET standard_code = CONCAT('LQ_', SUBSTRING(standard_code, 5))
 WHERE standard_code LIKE 'STD_%';

UPDATE liquidity_product_field
   SET standard_code = CONCAT('LQ_', SUBSTRING(standard_code, 5))
 WHERE standard_code LIKE 'STD_%';
