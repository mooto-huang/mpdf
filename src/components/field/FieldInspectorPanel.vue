<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { CopyDocument, Delete, EditPen } from '@element-plus/icons-vue'
import type { FieldModel, FieldType, FontFamily, TextAlign } from '../../models/field'
import { isLocalFontsSupported, querySystemFonts, type LocalFontInfo } from '../../services/font/fontService'
import { useThemeStore } from '../../stores/theme.store'

const props = defineProps<{
  field: FieldModel | null
  isEditMode: boolean
  totalFields: number
  currentPage: number
  pageCount: number
}>()

const emit = defineEmits<{
  updateField: [id: string, patch: Partial<FieldModel>]
  updateRect: [id: string, rect: FieldModel['rectPdf']]
  moveFieldPage: [id: string, pageIndex: number]
  copyField: [id: string]
  deleteField: [id: string]
  openDialog: [id: string]
}>()

const themeStore = useThemeStore()

const typeLabelMap: Record<FieldType, string> = {
  text: '文本框',
  checkbox: '复选框',
  radio: '单选框',
  choice: '下拉列表',
}

const isTextType = computed(() => props.field?.fieldType === 'text')
const isCheckboxType = computed(() => props.field?.fieldType === 'checkbox')
const isRadioType = computed(() => props.field?.fieldType === 'radio')
const isChoiceType = computed(() => props.field?.fieldType === 'choice')
const supportsTextFont = computed(() => isTextType.value || isChoiceType.value)

const choiceOptions = computed(() => props.field?.options ?? [])
const optionsText = computed(() => props.field?.options?.join('\n') ?? '')

const updateFieldProp = (patch: Partial<FieldModel>) => {
  if (!props.field || !props.isEditMode) return
  emit('updateField', props.field.id, patch)
}

const updateFlags = (patch: Partial<FieldModel['flags']>) => {
  if (!props.field || !props.isEditMode) return
  emit('updateField', props.field.id, {
    flags: {
      ...props.field.flags,
      ...patch,
    },
  })
}

const updateAppearance = (patch: Partial<FieldModel['appearance']>) => {
  if (!props.field || !props.isEditMode) return
  emit('updateField', props.field.id, {
    appearance: {
      ...props.field.appearance,
      ...patch,
    },
  })
}

const updateRadio = (patch: Partial<NonNullable<FieldModel['radio']>>) => {
  if (!props.field || !props.isEditMode) return
  emit('updateField', props.field.id, {
    radio: {
      groupName: props.field.radio?.groupName ?? props.field.fieldName,
      optionValue: props.field.radio?.optionValue ?? 'option-1',
      ...patch,
    },
  })
}

const updateRectAxis = (axis: keyof FieldModel['rectPdf'], value: number | undefined) => {
  if (!props.field || !props.isEditMode || value === undefined || Number.isNaN(value)) return
  const clamped = axis === 'width' || axis === 'height' ? Math.max(8, value) : Math.max(0, value)
  emit('updateRect', props.field.id, {
    ...props.field.rectPdf,
    [axis]: clamped,
  })
}

const noBorderColor = computed({
  get: () => !props.field?.appearance.borderColor,
  set: (val: boolean) => {
    updateAppearance({ borderColor: val ? undefined : '#000000' })
  },
})

const noBackgroundColor = computed({
  get: () => !props.field?.appearance.backgroundColor,
  set: (val: boolean) => {
    updateAppearance({ backgroundColor: val ? undefined : '#ffffff' })
  },
})

const unlimitedMaxLen = computed({
  get: () => !props.field?.maxLen,
  set: (val: boolean) => {
    updateFieldProp({ maxLen: val ? undefined : 128 })
  },
})

// ---- 系统字体 ----
const systemFonts = ref<LocalFontInfo[]>([])
const systemFontsLoading = ref(false)
const systemFontsLoaded = ref(false)

const uniqueSystemFonts = computed(() => {
  const familyMap = new Map<string, LocalFontInfo>()
  for (const font of systemFonts.value) {
    if (!familyMap.has(font.family) || font.style === 'Regular') {
      familyMap.set(font.family, font)
    }
  }
  return [...familyMap.values()].sort((a, b) => a.family.localeCompare(b.family))
})

const localFontSupported = computed(() => isLocalFontsSupported())

const loadSystemFonts = async () => {
  if (systemFontsLoading.value || systemFontsLoaded.value) return
  systemFontsLoading.value = true
  try {
    systemFonts.value = await querySystemFonts()
    systemFontsLoaded.value = true
  } catch {
    ElMessage.warning('加载系统字体失败')
  } finally {
    systemFontsLoading.value = false
  }
}

const alignments: Array<{ value: TextAlign; label: string }> = [
  { value: 'left', label: '左' },
  { value: 'center', label: '中' },
  { value: 'right', label: '右' },
]

const roundPt = (v: number) => Math.round(v * 10) / 10
</script>

<template>
  <aside class="inspector">
    <!-- 顶部标题栏 -->
    <div class="inspector-header">
      <div class="header-left">
        <span class="inspector-title">属性检查器</span>
        <span v-if="field" class="type-pill" :class="`tone-${field.fieldType}`">
          {{ typeLabelMap[field.fieldType] }}
        </span>
      </div>

      <div v-if="field && isEditMode" class="header-actions">
        <el-tooltip content="完整弹窗编辑" placement="top" :show-after="300">
          <button type="button" class="studio-btn icon-btn" @click="emit('openDialog', field.id)">
            <el-icon><EditPen /></el-icon>
          </button>
        </el-tooltip>
        <el-tooltip content="复制字段 (Ctrl+C)" placement="top" :show-after="300">
          <button type="button" class="studio-btn icon-btn" @click="emit('copyField', field.id)">
            <el-icon><CopyDocument /></el-icon>
          </button>
        </el-tooltip>
        <el-tooltip content="删除字段 (Delete)" placement="top" :show-after="300">
          <button type="button" class="studio-btn icon-btn danger" @click="emit('deleteField', field.id)">
            <el-icon><Delete /></el-icon>
          </button>
        </el-tooltip>
      </div>
    </div>

    <!-- 未选中空状态 -->
    <div v-if="!field" class="empty-inspector">
      <div class="empty-box">
        <div class="empty-glyph">{{ themeStore.isPixel ? '▣' : '✦' }}</div>
        <div class="empty-title">未选中表单域</div>
        <p class="empty-desc">
          {{
            isEditMode
              ? '点击画布或左侧列表中的字段，即可在此实时调整名称、字体、颜色与位置坐标。'
              : '当前处于预览填写模式。切换到「编辑模式」后可选择并修改字段属性。'
          }}
        </p>
        <div class="empty-stats tabular-nums">
          <span>当前页：第 {{ currentPage }} 页</span>
          <span>总字段：{{ totalFields }} 个</span>
        </div>
      </div>
    </div>

    <!-- 已选中字段属性 -->
    <el-scrollbar v-else class="inspector-body">
      <div class="inspector-content" :class="{ 'read-only-notice': !isEditMode }">
        <div v-if="!isEditMode" class="mode-banner">
          预览模式下属性为只读，请切换到「编辑模式」进行修改
        </div>

        <!-- 基本信息 -->
        <section class="prop-section">
          <div class="prop-heading">
            <span v-if="themeStore.isPixel">■ </span>基本信息
          </div>

          <div class="prop-field">
            <label class="prop-label">字段名称</label>
            <el-input
              size="small"
              :disabled="!isEditMode"
              :model-value="field.fieldName"
              placeholder="请输入字段名称"
              @input="(val: string) => updateFieldProp({ fieldName: val })"
            />
          </div>

          <div class="prop-field">
            <label class="prop-label">{{ isCheckboxType ? '默认勾选' : '默认值' }}</label>
            <el-input
              v-if="isTextType || isRadioType"
              size="small"
              :disabled="!isEditMode"
              :model-value="typeof field.defaultValue === 'string' ? field.defaultValue : ''"
              placeholder="输入默认值"
              @input="(val: string) => updateFieldProp({ defaultValue: val })"
            />
            <div v-else-if="isCheckboxType" class="switch-row">
              <span>{{ field.defaultValue ? '默认选中' : '默认未选中' }}</span>
              <el-switch
                size="small"
                :disabled="!isEditMode"
                :model-value="Boolean(field.defaultValue)"
                @change="(val: boolean) => updateFieldProp({ defaultValue: val })"
              />
            </div>
            <el-select
              v-else-if="isChoiceType"
              size="small"
              clearable
              filterable
              allow-create
              style="width: 100%"
              :disabled="!isEditMode"
              :model-value="typeof field.defaultValue === 'string' ? field.defaultValue : ''"
              placeholder="选择或输入默认值"
              @change="(val: string) => updateFieldProp({ defaultValue: val ?? '' })"
            >
              <el-option
                v-for="(option, index) in choiceOptions"
                :key="`${index}-${option}`"
                :label="option === '' ? `（空行 #${index + 1}）` : option"
                :value="option"
              />
            </el-select>
          </div>

          <div class="prop-field">
            <label class="prop-label">所在页码</label>
            <el-select
              size="small"
              style="width: 100%"
              :disabled="!isEditMode || pageCount <= 1"
              :model-value="field.pageIndex"
              @change="(val: number) => emit('moveFieldPage', field!.id, val)"
            >
              <el-option
                v-for="p in Math.max(1, pageCount)"
                :key="p"
                :label="`第 ${p} 页`"
                :value="p - 1"
              />
            </el-select>
          </div>

          <div class="flag-grid">
            <button
              type="button"
              class="flag-chip"
              :class="{ active: field.flags.required }"
              :disabled="!isEditMode"
              @click="updateFlags({ required: !field.flags.required })"
            >
              <span class="chip-dot" />
              <span>必填</span>
            </button>
            <button
              type="button"
              class="flag-chip"
              :class="{ active: field.flags.readOnly }"
              :disabled="!isEditMode"
              @click="updateFlags({ readOnly: !field.flags.readOnly })"
            >
              <span class="chip-dot" />
              <span>只读</span>
            </button>
            <button
              type="button"
              class="flag-chip"
              :class="{ active: field.flags.visibility === 'visible' }"
              :disabled="!isEditMode"
              @click="
                updateFlags({
                  visibility: field.flags.visibility === 'visible' ? 'hidden' : 'visible',
                })
              "
            >
              <span class="chip-dot" />
              <span>{{ field.flags.visibility === 'visible' ? '可见' : '隐藏' }}</span>
            </button>
          </div>
        </section>

        <div class="section-divider" />

        <!-- 外观与字体 -->
        <section class="prop-section">
          <div class="prop-heading">
            <span v-if="themeStore.isPixel">■ </span>外观与字体
          </div>

          <div v-if="supportsTextFont" class="prop-field">
            <div class="label-row">
              <label class="prop-label">字体</label>
              <button
                v-if="localFontSupported"
                type="button"
                class="link-btn"
                :disabled="!isEditMode || systemFontsLoading || systemFontsLoaded"
                @click="loadSystemFonts"
              >
                {{ systemFontsLoaded ? `已加载 ${uniqueSystemFonts.length}` : systemFontsLoading ? '加载中...' : '加载系统字体' }}
              </button>
            </div>
            <el-select
              size="small"
              style="width: 100%"
              :disabled="!isEditMode"
              :model-value="field.appearance.fontFamily ?? 'Helvetica'"
              @change="(val: FontFamily) => updateAppearance({ fontFamily: val })"
            >
              <el-option-group label="标准字体（PDF内置）">
                <el-option label="Helvetica" value="Helvetica" />
                <el-option label="Times Roman" value="TimesRoman" />
                <el-option label="Courier" value="Courier" />
              </el-option-group>
              <el-option-group v-if="systemFontsLoaded && uniqueSystemFonts.length > 0" label="系统字体">
                <el-option
                  v-for="font in uniqueSystemFonts"
                  :key="font.postscriptName"
                  :label="font.family"
                  :value="`system:${font.postscriptName}`"
                />
              </el-option-group>
              <el-option-group label="内置中文字体">
                <el-option label="思源黑体" value="source-han-sans" />
                <el-option label="思源宋体" value="source-han-serif" />
              </el-option-group>
            </el-select>
          </div>

          <div v-if="supportsTextFont" class="two-col">
            <div class="prop-field">
              <div class="label-row">
                <label class="prop-label">字号 (pt)</label>
                <el-checkbox
                  size="small"
                  :disabled="!isEditMode"
                  :model-value="Boolean(field.appearance.autoSize)"
                  @change="(val: boolean) => updateAppearance({ autoSize: val })"
                >
                  自动
                </el-checkbox>
              </div>
              <el-input-number
                size="small"
                style="width: 100%"
                :min="8"
                :max="72"
                :disabled="!isEditMode || Boolean(field.appearance.autoSize)"
                :model-value="field.appearance.fontSize ?? 12"
                @change="(val: number | undefined) => updateAppearance({ fontSize: val ?? 12 })"
              />
            </div>

            <div v-if="isTextType" class="prop-field">
              <label class="prop-label">对齐</label>
              <div class="seg-align">
                <button
                  v-for="item in alignments"
                  :key="item.value"
                  type="button"
                  class="align-btn"
                  :class="{ active: (field.appearance.align ?? 'left') === item.value }"
                  :disabled="!isEditMode"
                  @click="updateAppearance({ align: item.value })"
                >
                  {{ item.label }}
                </button>
              </div>
            </div>
          </div>

          <div v-if="supportsTextFont" class="prop-field">
            <label class="prop-label">文字颜色</label>
            <div class="color-box">
              <el-color-picker
                size="small"
                :disabled="!isEditMode"
                :model-value="field.appearance.textColor ?? '#000000'"
                @change="(val: string | null) => updateAppearance({ textColor: val ?? '#000000' })"
              />
              <span class="color-hex">{{ field.appearance.textColor || '#000000' }}</span>
            </div>
          </div>

          <div class="two-col">
            <div class="prop-field">
              <div class="label-row">
                <label class="prop-label">边框色</label>
                <el-checkbox v-model="noBorderColor" size="small" :disabled="!isEditMode">无</el-checkbox>
              </div>
              <div class="color-box">
                <el-color-picker
                  size="small"
                  show-alpha
                  :disabled="!isEditMode || noBorderColor"
                  :model-value="field.appearance.borderColor ?? '#000000'"
                  @change="(val: string | null) => updateAppearance({ borderColor: val ?? undefined })"
                />
                <span class="color-hex">{{ field.appearance.borderColor || '透明' }}</span>
              </div>
            </div>

            <div class="prop-field">
              <div class="label-row">
                <label class="prop-label">背景色</label>
                <el-checkbox v-model="noBackgroundColor" size="small" :disabled="!isEditMode">透明</el-checkbox>
              </div>
              <div class="color-box">
                <el-color-picker
                  size="small"
                  show-alpha
                  :disabled="!isEditMode || noBackgroundColor"
                  :model-value="field.appearance.backgroundColor ?? '#ffffff'"
                  @change="(val: string | null) => updateAppearance({ backgroundColor: val ?? undefined })"
                />
                <span class="color-hex">{{ field.appearance.backgroundColor || '透明' }}</span>
              </div>
            </div>
          </div>
        </section>

        <!-- 类型专属高级属性 -->
        <template v-if="isTextType || isRadioType || isChoiceType">
          <div class="section-divider" />
          <section class="prop-section">
            <div class="prop-heading">
              <span v-if="themeStore.isPixel">■ </span>字段专属选项
            </div>

            <template v-if="isTextType">
              <div class="switch-row">
                <span class="prop-label">多行文本模式</span>
                <el-switch
                  size="small"
                  :disabled="!isEditMode"
                  :model-value="Boolean(field.multiline)"
                  @change="(val: boolean) => updateFieldProp({ multiline: val })"
                />
              </div>

              <div class="prop-field">
                <div class="label-row">
                  <label class="prop-label">最大字符数</label>
                  <el-checkbox v-model="unlimitedMaxLen" size="small" :disabled="!isEditMode">不限制</el-checkbox>
                </div>
                <el-input-number
                  size="small"
                  style="width: 100%"
                  :min="1"
                  :max="2000"
                  :disabled="!isEditMode || unlimitedMaxLen"
                  :model-value="field.maxLen ?? 128"
                  @change="(val: number | undefined) => updateFieldProp({ maxLen: val ?? 128 })"
                />
              </div>
            </template>

            <template v-else-if="isRadioType">
              <div class="prop-field">
                <label class="prop-label">单选组名</label>
                <el-input
                  size="small"
                  :disabled="!isEditMode"
                  :model-value="field.radio?.groupName ?? ''"
                  placeholder="group_name"
                  @input="(val: string) => updateRadio({ groupName: val })"
                />
              </div>
              <div class="prop-field">
                <label class="prop-label">单选项值</label>
                <el-input
                  size="small"
                  :disabled="!isEditMode"
                  :model-value="field.radio?.optionValue ?? ''"
                  placeholder="option_value"
                  @input="(val: string) => updateRadio({ optionValue: val })"
                />
              </div>
            </template>

            <template v-else-if="isChoiceType">
              <div class="prop-field">
                <label class="prop-label">选项列表（每行一项，支持空行）</label>
                <el-input
                  type="textarea"
                  :rows="4"
                  size="small"
                  :disabled="!isEditMode"
                  :model-value="optionsText"
                  placeholder="每行一个选项"
                  @input="(val: string) => updateFieldProp({ options: val.split(/\r?\n/) })"
                />
              </div>
            </template>
          </section>
        </template>

        <div class="section-divider" />

        <!-- 几何尺寸 -->
        <section class="prop-section">
          <div class="prop-heading">
            <span v-if="themeStore.isPixel">■ </span>几何尺寸 (PDF pt)
          </div>
          <div class="geom-grid tabular-nums">
            <div class="geom-cell">
              <span class="geom-axis">X</span>
              <el-input-number
                size="small"
                :controls="false"
                :precision="1"
                :disabled="!isEditMode"
                :model-value="roundPt(field.rectPdf.x)"
                @change="(val: number | undefined) => updateRectAxis('x', val)"
              />
            </div>
            <div class="geom-cell">
              <span class="geom-axis">Y</span>
              <el-input-number
                size="small"
                :controls="false"
                :precision="1"
                :disabled="!isEditMode"
                :model-value="roundPt(field.rectPdf.y)"
                @change="(val: number | undefined) => updateRectAxis('y', val)"
              />
            </div>
            <div class="geom-cell">
              <span class="geom-axis">W</span>
              <el-input-number
                size="small"
                :controls="false"
                :precision="1"
                :min="8"
                :disabled="!isEditMode"
                :model-value="roundPt(field.rectPdf.width)"
                @change="(val: number | undefined) => updateRectAxis('width', val)"
              />
            </div>
            <div class="geom-cell">
              <span class="geom-axis">H</span>
              <el-input-number
                size="small"
                :controls="false"
                :precision="1"
                :min="8"
                :disabled="!isEditMode"
                :model-value="roundPt(field.rectPdf.height)"
                @change="(val: number | undefined) => updateRectAxis('height', val)"
              />
            </div>
          </div>
        </section>
      </div>
    </el-scrollbar>
  </aside>
</template>

<style scoped>
.inspector {
  width: 288px;
  border-left: var(--border-width) solid var(--border-color);
  background: var(--bg-inspector);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  min-height: 0;
}

.inspector-header {
  height: 46px;
  padding: 0 14px;
  border-bottom: var(--border-width) solid var(--border-color);
  background: var(--bg-sidebar);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.inspector-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}

.type-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--border-color);
}

.tone-text {
  background: rgba(79, 70, 229, 0.14);
  color: #4f46e5;
}

.tone-checkbox {
  background: rgba(16, 185, 129, 0.14);
  color: #059669;
}

.tone-radio {
  background: rgba(245, 158, 11, 0.15);
  color: #d97706;
}

.tone-choice {
  background: rgba(124, 58, 237, 0.14);
  color: #7c3aed;
}

:root[data-theme='pixel'] .type-pill {
  color: #ffffff;
  border-color: #272448;
}

:root[data-theme='pixel'] .tone-text {
  background: #4f46e5;
}

:root[data-theme='pixel'] .tone-checkbox {
  background: #10b981;
}

:root[data-theme='pixel'] .tone-radio {
  background: #f59e0b;
}

:root[data-theme='pixel'] .tone-choice {
  background: #7c3aed;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}

.icon-btn {
  width: 26px;
  height: 26px;
  padding: 0;
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
  background: var(--bg-card);
  color: var(--text-secondary);
  box-shadow: var(--shadow-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.icon-btn:hover {
  background: var(--bg-hover);
  color: var(--accent);
}

.icon-btn.danger:hover {
  color: var(--danger);
  background: rgba(239, 68, 68, 0.12);
}

.empty-inspector {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.empty-box {
  width: 100%;
  padding: 24px 18px;
  text-align: center;
  background: var(--bg-panel);
  border: var(--border-width) dashed var(--border-strong);
  border-radius: var(--radius-lg);
}

.empty-glyph {
  font-size: 24px;
  color: var(--accent);
  margin-bottom: 8px;
}

.empty-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 6px;
}

.empty-desc {
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
  margin-bottom: 14px;
}

.empty-stats {
  display: flex;
  justify-content: center;
  gap: 12px;
  font-size: 11px;
  font-family: var(--mono);
  color: var(--text-secondary);
  padding-top: 10px;
  border-top: 1px solid var(--border-color);
}

.inspector-body {
  flex: 1;
  min-height: 0;
}

.inspector-content {
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.mode-banner {
  padding: 8px 10px;
  font-size: 11px;
  line-height: 1.4;
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
  color: var(--text-secondary);
}

.prop-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.prop-heading {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--text-muted);
  text-transform: uppercase;
}

.prop-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.prop-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.link-btn {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 11px;
  font-weight: 600;
  color: var(--accent);
  cursor: pointer;
}

.link-btn:disabled {
  color: var(--text-muted);
  cursor: default;
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
  font-size: 12px;
  color: var(--text-primary);
}

.flag-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}

.flag-chip {
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  color: var(--text-secondary);
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
  cursor: pointer;
  transition: all 0.15s ease;
}

.flag-chip .chip-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-pill);
  background: var(--border-strong);
}

.flag-chip.active {
  background: var(--accent-soft);
  border-color: var(--accent);
  color: var(--accent);
}

.flag-chip.active .chip-dot {
  background: var(--accent);
}

:root[data-theme='pixel'] .flag-chip.active {
  background: var(--accent);
  color: #ffffff;
  border-color: #272448;
  box-shadow: 2px 2px 0 #272448;
}

:root[data-theme='pixel'] .flag-chip.active .chip-dot {
  background: #10b981;
}

.flag-chip:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.section-divider {
  height: 1px;
  background: var(--border-color);
}

:root[data-theme='pixel'] .section-divider {
  height: 0;
  border-top: 2px dashed #cbc4b5;
}

.two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.seg-align {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  height: 28px;
  padding: 2px;
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
}

.align-btn {
  border: none;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
}

.align-btn.active {
  background: var(--accent);
  color: var(--accent-fg);
}

.color-box {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 6px;
  height: 30px;
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
}

.color-hex {
  font-size: 11px;
  font-family: var(--mono);
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.geom-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}

.geom-cell {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-sm);
}

.geom-axis {
  font-size: 11px;
  font-family: var(--mono);
  font-weight: 700;
  color: var(--text-muted);
}

.geom-cell :deep(.el-input-number) {
  width: 100%;
}

.geom-cell :deep(.el-input__wrapper) {
  box-shadow: none !important;
  background: transparent;
  padding: 0 2px;
}

.geom-cell :deep(.el-input__inner) {
  text-align: right;
  font-family: var(--mono);
  font-size: 12px;
  font-weight: 600;
}
</style>
