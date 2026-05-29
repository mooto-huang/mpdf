<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { FieldDraft, FieldModel } from '../../models/field'
import { validateFieldDraft } from '../../utils/validation'

const props = defineProps<{
  modelValue: boolean
  mode: 'create' | 'edit'
  field: FieldModel | null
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
  borderColor: '#409eff',
  backgroundColor: '#ffffff',
  align: 'left',
  multiline: false,
  maxLen: 128,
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
      state.fieldType = 'text'
      state.fieldName = ''
      state.defaultValue = ''
      state.readOnly = false
      state.required = false
      state.visibility = 'visible'
      state.fontSize = 12
  state.autoSize = false
      state.borderColor = '#409eff'
      state.backgroundColor = '#ffffff'
      state.align = 'left'
      state.multiline = false
      state.maxLen = 128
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
    state.borderColor = props.field.appearance.borderColor ?? '#409eff'
    state.backgroundColor = props.field.appearance.backgroundColor ?? '#ffffff'
    state.align = props.field.appearance.align ?? 'left'
    state.multiline = props.field.multiline ?? false
    state.maxLen = props.field.maxLen ?? 128
    state.optionsText = props.field.options?.join('\n') ?? ''
    state.radioGroupName = props.field.radio?.groupName ?? ''
    state.radioOptionValue = props.field.radio?.optionValue ?? ''
  },
)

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
    <el-form label-width="120px">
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

      <el-form-item label="是否只读">
        <el-switch v-model="state.readOnly" />
      </el-form-item>

      <el-form-item label="是否必填">
        <el-switch v-model="state.required" />
      </el-form-item>

      <el-form-item label="可见性">
        <el-select v-model="state.visibility">
          <el-option label="visible" value="visible" />
          <el-option label="hidden" value="hidden" />
        </el-select>
      </el-form-item>

      <el-form-item label="自动字号" v-if="supportsTextFont">
        <el-checkbox v-model="state.autoSize">启用（/DA 字号写入 0）</el-checkbox>
      </el-form-item>

      <el-form-item label="字体大小" v-if="supportsTextFont">
        <el-input-number v-model="state.fontSize" :min="8" :max="72" :disabled="state.autoSize" />
      </el-form-item>

      <el-form-item label="边框颜色">
        <el-color-picker v-model="state.borderColor" show-alpha />
      </el-form-item>

      <el-form-item label="背景色">
        <el-color-picker v-model="state.backgroundColor" show-alpha />
      </el-form-item>

      <el-form-item label="对齐方式" v-if="isTextType">
        <el-select v-model="state.align">
          <el-option label="左对齐" value="left" />
          <el-option label="居中" value="center" />
          <el-option label="右对齐" value="right" />
        </el-select>
      </el-form-item>

      <el-form-item label="多行模式" v-if="isTextType">
        <el-switch v-model="state.multiline" />
      </el-form-item>

      <el-form-item label="最大字符数" v-if="isTextType">
        <el-input-number v-model="state.maxLen" :min="1" :max="2000" />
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

    <template #footer>
      <el-button @click="closeDialog">取消</el-button>
      <el-button type="primary" @click="onSave">保存</el-button>
    </template>
  </el-dialog>
</template>
