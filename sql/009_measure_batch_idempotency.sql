-- 批次保存幂等：为 request_id / import_batch_id 增加数据库级唯一约束。
-- 只改结构，不改存量数据。执行前若已有重复值，ALTER 会失败；先清理重复再重跑。
-- 空字符串表示“没有幂等键”，生成列转成 NULL，唯一索引允许多行 NULL。

SET @has_request_key := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'measure_batch'
     AND COLUMN_NAME = 'request_key'
);
SET @sql := IF(@has_request_key = 0,
  'ALTER TABLE measure_batch ADD COLUMN request_key VARCHAR(80) GENERATED ALWAYS AS (NULLIF(request_id, '''')) STORED',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_import_key := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'measure_batch'
     AND COLUMN_NAME = 'import_key'
);
SET @sql := IF(@has_import_key = 0,
  'ALTER TABLE measure_batch ADD COLUMN import_key VARCHAR(40) GENERATED ALWAYS AS (NULLIF(import_batch_id, '''')) STORED',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_request_index := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'measure_batch'
     AND INDEX_NAME = 'uk_measure_batch_request'
);
SET @sql := IF(@has_request_index = 0,
  'ALTER TABLE measure_batch ADD UNIQUE KEY uk_measure_batch_request (request_key)',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_import_index := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'measure_batch'
     AND INDEX_NAME = 'uk_measure_batch_import'
);
SET @sql := IF(@has_import_index = 0,
  'ALTER TABLE measure_batch ADD UNIQUE KEY uk_measure_batch_import (import_key)',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
