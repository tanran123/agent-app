-- 删除主任务时保留计量批次：只打“随任务删除”标记，不物理删除 measure_batch / measure_line。
-- 幂等迁移：已有列/索引时跳过，不修改存量数据。

SET @has_column := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'measure_batch'
     AND COLUMN_NAME = 'task_deleted'
);
SET @sql := IF(@has_column = 0,
  'ALTER TABLE measure_batch ADD COLUMN task_deleted TINYINT NOT NULL DEFAULT 0 AFTER request_id',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_column := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'measure_batch'
     AND COLUMN_NAME = 'deleted_task_id'
);
SET @sql := IF(@has_column = 0,
  'ALTER TABLE measure_batch ADD COLUMN deleted_task_id VARCHAR(40) NOT NULL DEFAULT '''' AFTER task_deleted',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_column := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'measure_batch'
     AND COLUMN_NAME = 'deleted_at'
);
SET @sql := IF(@has_column = 0,
  'ALTER TABLE measure_batch ADD COLUMN deleted_at VARCHAR(32) NOT NULL DEFAULT '''' AFTER deleted_task_id',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @has_index := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'measure_batch'
     AND INDEX_NAME = 'idx_measure_batch_deleted'
);
SET @sql := IF(@has_index = 0,
  'ALTER TABLE measure_batch ADD KEY idx_measure_batch_deleted (task_deleted, deleted_task_id)',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
