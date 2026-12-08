-- 批次审计：记录写入批次的账号，历史批次允许为空。
-- 幂等迁移：已有列时跳过，不修改存量数据。

SET @has_column := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'measure_batch'
     AND COLUMN_NAME = 'operator'
);
SET @sql := IF(@has_column = 0,
  'ALTER TABLE measure_batch ADD COLUMN operator VARCHAR(64) NOT NULL DEFAULT '''' AFTER request_id',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
