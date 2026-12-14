## ADDED Requirements

### Requirement: Separate acquisition and delivery

工作台 SHALL 提供「获取岗位」和「筛选与投递」两个独立入口。已有岗位的投递 SHALL 在筛选与投递页发起并反馈。

#### Scenario: After a search
- **WHEN** 找岗结束且已有入库记录
- **THEN** 用户可从找岗结果进入筛选与投递页查看岗位，找岗不会触发对外投递

#### Scenario: Review an existing job
- **WHEN** 用户选择投递某一入库岗位
- **THEN** 保留当前列表和筛选，继续使用已有投递确认和执行保护

### Requirement: Filter the persisted ledger

筛选与投递页 SHALL 提供关键词、城市、月薪、经验、学历、公司行业和投递状态筛选，并允许清空已应用条件。已应用条件 SHALL 在分页前作用于当前来源的岗位库。

#### Scenario: Apply a monthly range
- **WHEN** 用户从 BOSS 直聘网页的预设月薪档位中选择一档并应用筛选
- **THEN** 只显示有明确可比较月薪且与选择区间相交的岗位，结果总数和分页一致
- **AND** 选择「不限」时取消月薪筛选

#### Scenario: Begin automated delivery
- **WHEN** 用户从列表页打开自动投递
- **THEN** 界面说明使用已确认的求职意向，保留发送前确认，列表临时条件不改变自动投递范围。
