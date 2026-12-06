<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { FieldDraft, FieldModel, FieldType, FontFamily } from '../../models/field'
import { validateFieldDraft } from '../../utils/validation'
import { isLocalFontsSupported, querySystemFonts, type LocalFontInfo } from '../../services/font/fontService'

const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  field: FieldModel | null
  initialType?: FieldType
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [draft: FieldDraft]
}>()

const state = reactive<FieldDraft>({
  fieldType: 'text',
  fieldName: '',
  defaultValue: '',
  readOnly: false,
  required: false,
  visibility: 'visible',
  fontSize: 12,
  autoSize: false,
  textColor: '#000000',
  borderColor: '#000000',
  backgroundColor: undefined,
  align: 'left',
  fontFamily: 'Helvetica' as FontFamily,
  multiline: false,
  maxLen: undefined,
  optionsText: '',
  radioGroupName: '',
  radioOptionValue: '',
})

const isTextType = computed(() => state.fieldType === 'text')
const isCheckboxType = computed(() => state.fieldType === 'checkbox')
const isChoiceType = computed(() => state.fieldType === 'choice')
const isRadioType = computed(() => state.fieldType === 'radio')
const supportsTextFont = computed(() => state.fieldType === 'text' || state.fieldType === 'choice')
const choiceOptions = computed(() => (state.optionsText ?? '').split(/\r?\n/))

// ---- 边框颜色"无" ----
const noBorderColor = computed({
  get: () => !state.borderColor,
  set: (val: boolean) => {
    state.borderColor = val ? undefined : '#000000'
  },
})

// ---- 背景色"透明" ----
const noBackgroundColor = computed({
  get: () => !state.backgroundColor,
  set: (val: boolean) => {
    state.backgroundColor = val ? undefined : '#ffffff'
  },
})

// ---- 最大字符数"不限制" ----
const unlimitedMaxLen = computed({
  get: () => !state.maxLen,
  set: (val: boolean) => {
    state.maxLen = val ? undefined : 128
  },
})

const activeCollapse = computed(() => {
  const panels = ['basic']
  if (supportsTextFont.value || isTextType.value) {
    panels.push('style')
  }
  panels.push('advanced')
  return panels
})

watch(
  () => state.fieldType,
  (type) => {
    if (type === 'checkbox') {
      if (typeof state.defaultValue !== 'boolean') {
        state.defaultValue = false
      }
      return
    }

    if (typeof state.defaultValue !== 'string') {
      state.defaultValue = ''
    }
  },
)

watch(
  () => state.radioOptionValue,
  (value) => {
    if (state.fieldType !== 'radio') {
      return
    }
    if (!value?.trim()) {
      return
    }
    if (typeof state.defaultValue !== 'string' || !state.defaultValue.trim()) {
      state.defaultValue = value
    }
  },
)

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) {
      return
    }

    if (!props.field) {
      const nextType = props.initialType ?? 'text'
      state.fieldType = nextType
      state.fieldName = ''
      state.defaultValue = nextType === 'checkbox' ? false : ''
      state.readOnly = false
      state.required = false
      state.visibility = 'visible'
      state.fontSize = 12
      state.autoSize = false
      state.textColor = '#000000'
      state.borderColor = '#000000'
      state.backgroundColor = undefined
      state.align = 'left'
      state.fontFamily = 'Helvetica'
      state.multiline = false
      state.maxLen = undefined
      state.optionsText = ''
      state.radioGroupName = ''
      state.radioOptionValue = ''
      return
    }

    state.fieldType = props.field.fieldType
    state.fieldName = props.field.fieldName
    state.defaultValue = props.field.defaultValue
    state.readOnly = props.field.flags.readOnly
    state.required = props.field.flags.required
    state.visibility = props.field.flags.visibility
    state.fontSize = props.field.appearance.fontSize ?? 12
    state.autoSize = props.field.appearance.autoSize ?? false
    state.textColor = props.field.appearance.textColor ?? '#000000'
    state.borderColor = props.field.appearance.borderColor ?? undefined
    state.backgroundColor = props.field.appearance.backgroundColor ?? undefined
    state.align = props.field.appearance.align ?? 'left'
    state.fontFamily = props.field.appearance.fontFamily ?? 'Helvetica'
    state.multiline = props.field.multiline ?? false
    state.maxLen = props.field.maxLen ?? undefined
    state.optionsText = props.field.options?.join('\n') ?? ''
    state.radioGroupName = props.field.radio?.groupName ?? ''
    state.radioOptionValue = props.field.radio?.optionValue ?? ''
  },
)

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

const loadSystemFonts = async () => {
  if (systemFontsLoading.value || systemFontsLoaded.value) return
  systemFontsLoading.value = true
  try {
    const fonts = await querySystemFonts()
    systemFonts.value = fonts
    systemFontsLoaded.value = true
  } catch {
    ElMessage.warning('加载系统字体失败')
  } finally {
    systemFontsLoading.value = false
  }
}

const localFontSupported = computed(() => isLocalFontsSupported())

const systemFontBtnText = computed(() => {
  if (systemFontsLoaded.value) return `已加载 (${uniqueSystemFonts.value.length} 个)`
  return '加载系统字体'
})

const closeDialog = () => {
  emit('update:modelValue', false)
}

const onSave = () => {
  const error = validateFieldDraft(state)
  if (error) {
    ElMessage.warning(error)
    return
  }
  emit('save', { ...state })
  closeDialog()
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    :title="mode === 'create' ? '插入表单域' : '编辑表单域'"
    width="640px"
    @close="closeDialog"
  >
    <el-collapse v-model="activeCollapse" class="field-collapse">
      <!-- 基本信息 -->
      <el-collapse-item title="基本信息" name="basic">
        <el-form label-width="100px">
          <el-form-item label="字段类型">
            <el-select v-model="state.fieldType" :disabled="mode === 'edit'">
              <el-option label="文本框" value="text" />
              <el-option label="复选框" value="checkbox" />
              <el-option label="单选按钮" value="radio" />
              <el-option label="下拉列表" value="choice" />
            </el-select>
          </el-form-item>

          <el-form-item label="字段名称">
            <el-input v-model="state.fieldName" placeholder="请输入字段名称" />
          </el-form-item>

          <el-form-item label="默认值" v-if="isTextType">
            <el-input v-model="state.defaultValue" placeholder="文本默认值" />
          </el-form-item>

          <el-form-item label="默认勾选" v-else-if="isCheckboxType">
            <el-switch
              :model-value="Boolean(state.defaultValue)"
              active-text="选中"
              inactive-text="未选中"
              @update:model-value="(value: boolean) => (state.defaultValue = value)"
            />
          </el-form-item>

          <el-form-item label="默认选项" v-else-if="isRadioType">
            <el-input v-model="state.defaultValue" placeholder="默认选中的单选项值" />
          </el-form-item>

          <el-form-item label="默认选项" v-else-if="isChoiceType">
            <el-select v-model="state.defaultValue" placeholder="选择默认值（可留空）" clearable filterable allow-create>
              <el-option
                v-for="(option, index) in choiceOptions"
                :key="`${index}-${option}`"
                :label="option === '' ? `（空行 #${index + 1}）` : option"
                :value="option"
              />
            </el-select>
          </el-form-item>
        </el-form>
      </el-collapse-item>

      <!-- 样式设置 -->
      <el-collapse-item title="样式设置" name="style" v-if="supportsTextFont || isTextType">
        <el-form label-width="100px">
          <el-form-item label="自动字号" v-if="supportsTextFont">
            <el-checkbox v-model="state.autoSize">自动调整字体大小以适应字段</el-checkbox>
          </el-form-item>

          <el-form-item label="字体大小" v-if="supportsTextFont">
            <el-input-number v-model="state.fontSize" :min="8" :max="72" :disabled="state.autoSize" />
          </el-form-item>

          <el-form-item label="字体" v-if="supportsTextFont">
            <div style="display: flex; gap: 8px; align-items: flex-start; flex-direction: column; width: 100%;">
              <el-select v-model="state.fontFamily" style="width: 100%;">
                <el-option-group label="标准字体（PDF内置，无需嵌入）">
                  <el-option label="Helvetica" value="Helvetica" />
                  <el-option label="Times Roman" value="TimesRoman" />
                  <el-option label="Courier" value="Courier" />
                </el-option-group>
                <el-option-group label="系统字体" v-if="systemFontsLoaded && uniqueSystemFonts.length > 0">
                  <el-option
                    v-for="font in uniqueSystemFonts"
                    :key="font.postscriptName"
                    :label="font.family"
                    :value="`system:${font.postscriptName}`"
                  />
                </el-option-group>
                <el-option-group label="内置字体（中文支持）">
                  <el-option label="思源黑体" value="source-han-sans" />
                  <el-option label="思源宋体" value="source-han-serif" />
                </el-option-group>
              </el-select>
              <el-tooltip :content="localFontSupported ? '' : '浏览器不支持'" placement="top">
                <el-button
                  size="small"
                  :loading="systemFontsLoading"
                  :disabled="!localFontSupported || systemFontsLoaded"
                  @click="loadSystemFonts"
                >
                  {{ systemFontBtnText }}
                </el-button>
              </el-tooltip>
            </div>
          </el-form-item>

          <el-form-item label="对齐方式" v-if="isTextType">
            <el-select v-model="state.align">
              <el-option label="左对齐" value="left" />
              <el-option label="居中" value="center" />
              <el-option label="右对齐" value="right" />
            </el-select>
          </el-form-item>

          <el-form-item label="文字颜色" v-if="supportsTextFont">
            <el-color-picker v-model="state.textColor" />
          </el-form-item>

          <el-form-item label="边框颜色">
            <div style="display: flex; gap: 8px; align-items: center;">
              <el-checkbox v-model="noBorderColor">无</el-checkbox>
              <el-color-picker v-model="state.borderColor" show-alpha :disabled="noBorderColor" />
            </div>
          </el-form-item>

          <el-form-item label="背景色">
            <div style="display: flex; gap: 8px; align-items: center;">
              <el-checkbox v-model="noBackgroundColor">透明</el-checkbox>
              <el-color-picker v-model="state.backgroundColor" show-alpha :disabled="noBackgroundColor" />
            </div>
          </el-form-item>
        </el-form>
      </el-collapse-item>

      <!-- 高级设置 -->
      <el-collapse-item title="高级设置" name="advanced">
        <el-form label-width="100px">
          <el-form-item label="是否只读">
            <el-switch v-model="state.readOnly" />
          </el-form-item>

          <el-form-item label="是否必填">
            <el-switch v-model="state.required" />
          </el-form-item>

          <el-form-item label="可见性">
            <el-select v-model="state.visibility">
              <el-option label="可见" value="visible" />
              <el-option label="隐藏" value="hidden" />
            </el-select>
          </el-form-item>

          <el-form-item label="多行模式" v-if="isTextType">
            <el-switch v-model="state.multiline" />
          </el-form-item>

          <el-form-item label="最大字符数" v-if="isTextType">
            <div style="display: flex; gap: 8px; align-items: center;">
              <el-checkbox v-model="unlimitedMaxLen">不限制</el-checkbox>
              <el-input-number v-model="state.maxLen" :min="1" :max="2000" :disabled="unlimitedMaxLen" />
            </div>
          </el-form-item>

          <el-form-item label="单选组名" v-if="isRadioType">
            <el-input v-model="state.radioGroupName" placeholder="group_name" />
          </el-form-item>

          <el-form-item label="单选项值" v-if="isRadioType">
            <el-input v-model="state.radioOptionValue" placeholder="option_value" />
          </el-form-item>

          <el-form-item label="选项列表" v-if="isChoiceType">
            <el-input
              v-model="state.optionsText"
              type="textarea"
              :rows="5"
              placeholder="每行一个选项，允许空行"
            />
          </el-form-item>
        </el-form>
      </el-collapse-item>
    </el-collapse>

    <template #footer>
      <el-button @click="closeDialog">取消</el-button>
      <el-button type="primary" @click="onSave">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.field-collapse {
  border: none;
}

.field-collapse :deep(.el-collapse-item__header) {
  font-weight: 600;
  font-size: 14px;
  color: var(--text-primary);
  background: var(--bg-panel);
  padding: 0 12px;
  border-radius: var(--radius-sm);
  border-bottom: none;
}

.field-collapse :deep(.el-collapse-item__wrap) {
  border-bottom: none;
}

.field-collapse :deep(.el-collapse-item__content) {
  padding: 12px 0 0;
}
</style>
