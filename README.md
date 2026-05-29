# MPDF - PDF 表单编辑器

一个基于 `Vue3 + TypeScript + Element Plus` 的前端 SPA，用于查看 PDF 并编辑表单域。

项目采用双引擎：

- `pdf.js`：负责 PDF 页面渲染
- `pdf-lib`：负责表单字段读取、写回和导出

## 当前能力（已实现）

### 文档与页面

- 打开本地 PDF 文件并进入编辑页
- 多页浏览（上一页/下一页）
- 缩放预览（工具栏）

### 编辑模式

- 编辑/退出编辑切换
- 高亮显示当前页表单域及字段名
- 字段拖拽移动
- 8 控制点缩放（上、下、左、右、四角）
- 双击字段打开编辑弹窗

### 字段编辑

- 字段类型：`text` / `checkbox` / `radio` / `choice`
- 可编辑属性：
	- 字段名
	- 默认值
	- 只读、必填
	- 可见性（`visible` / `hidden`）
	- 基础外观（字号、边框色、背景色、对齐）
	- 文本框：多行、最大字符数
	- 单选：组名、选项值
	- 下拉：多行选项输入（保留空行）
- 字段列表（左侧）支持跨页定位和高亮选中

### 导出

- 导出前强约束：必须先退出编辑模式
- 支持将编辑结果写回 PDF 并下载
- 非文本字段（checkbox/radio/choice）支持创建或更新的首版写回逻辑
- 导出时会内嵌中文字体（思源黑体）以支持中文字符显示

## 中文导出字体准备

请将字体文件放到：

- `public/fonts/SourceHanSansSC-Regular.otf`

详细说明见：`public/fonts/README.md`。

## 已确认的业务约束

- `fieldName` 允许重复（不做全局唯一校验）
- `radio` 按组管理
- `choice` 选项按用户输入原样保留（包括空行）
- 第一版仅支持基础样式

## 项目结构（核心目录）

```text
src/
	components/
		field/            # 字段覆盖层、弹窗
		layout/           # 顶部工具栏、左侧栏
		pdf/              # PDF 视图与渲染容器
	pages/              # 首页、编辑页
	services/
		editor/           # 坐标转换服务
		pdf/              # 渲染、字段解析、导出服务
	stores/             # Pinia 状态管理
	utils/              # 几何与校验工具
tests/unit/           # 单元测试
```

## 本地开发

```bash
npm install
npm run dev
```

## 质量检查

```bash
npm run build
npm run test
```

## 当前测试覆盖

- `tests/unit/geometry.spec.ts`：拖拽/缩放相关几何逻辑
- `tests/unit/fieldValidation.spec.ts`：字段弹窗校验规则

## 下一步计划

- 增加字段级删除/复制能力
- 增强导出样式映射（边框、背景、字体细节）
- 增加更多组件级与流程级测试
