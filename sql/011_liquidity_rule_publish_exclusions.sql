-- 流动性规则停用可见性：快照记录本次发布排除的已停用规则清单。
-- 只加元数据列，不改判定逻辑，不影响存量快照。

SET @has_excluded_rules_json := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rule_config_snapshot'
     AND COLUMN_NAME = 'excluded_rules_json'
);
SET @sql := IF(@has_excluded_rules_json = 0,
  'ALTER TABLE rule_config_snapshot ADD COLUMN excluded_rules_json JSON NULL AFTER config_hash',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
