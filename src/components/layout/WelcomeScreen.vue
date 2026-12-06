<script setup lang="ts">
import { ref } from 'vue'
import { UploadFilled } from '@element-plus/icons-vue'
import { useThemeStore } from '../../stores/theme.store'

const emit = defineEmits<{
  openPdf: []
  dropPdf: [file: File]
}>()

const themeStore = useThemeStore()
const isDragging = ref(false)

const onDragOver = (event: DragEvent) => {
  event.preventDefault()
  isDragging.value = true
}

const onDragLeave = () => {
  isDragging.value = false
}

const onDrop = (event: DragEvent) => {
  event.preventDefault()
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) {
    emit('dropPdf', file)
  }
}
</script>

<template>
  <div class="welcome-state">
    <div class="welcome-card">
      <!-- 顶部徽标与插画 -->
      <div class="hero-top">
        <div class="hero-badge">
          <span class="badge-dot" />
          <span>{{ themeStore.isPixel ? 'STAGE 0 · 本地隐私双引擎工作台' : '本地隐私处理 · 双引擎驱动 (pdf.js + pdf-lib)' }}</span>
        </div>

        <!-- 插画区：现代矢量 vs 复古像素 -->
        <div class="hero-illustration" aria-hidden="true">
          <svg v-if="themeStore.isPixel" class="pixel-illus" viewBox="0 0 64 48" shape-rendering="crispEdges">
            <!-- Shadow -->
            <rect x="18" y="8" width="32" height="38" fill="#272448" />
            <!-- Document sheet -->
            <rect x="15" y="5" width="32" height="38" fill="#ffffff" stroke="#272448" stroke-width="2" />
            <!-- Corner fold -->
            <rect x="39" y="5" width="8" height="8" fill="#e8e1d1" />
            <!-- Form fields inside pixel doc -->
            <rect x="20" y="13" width="20" height="4" fill="#cbd5e1" />
            <rect x="20" y="21" width="22" height="7" fill="#eef2ff" stroke="#4f46e5" stroke-width="2" />
            <rect x="19" y="20" width="2" height="2" fill="#4f46e5" />
            <rect x="41" y="20" width="2" height="2" fill="#4f46e5" />
            <rect x="19" y="27" width="2" height="2" fill="#4f46e5" />
            <rect x="41" y="27" width="2" height="2" fill="#4f46e5" />
            <rect x="20" y="32" width="6" height="6" fill="#10b981" />
            <rect x="28" y="34" width="12" height="2" fill="#94a3b8" />
          </svg>

          <svg v-else class="modern-illus" viewBox="0 0 120 84" fill="none">
            <rect x="24" y="10" width="56" height="68" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" transform="rotate(-5 24 10)" />
            <rect x="40" y="10" width="56" height="68" rx="6" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" transform="rotate(5 96 10)" />
            <rect x="32" y="6" width="56" height="72" rx="8" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
            <rect x="40" y="16" width="26" height="5" rx="2.5" fill="#e2e8f0" />
            <rect x="40" y="28" width="40" height="14" rx="4" fill="#eef2ff" stroke="#4f46e5" stroke-width="1.5" />
            <circle cx="40" cy="28" r="2.2" fill="#ffffff" stroke="#4f46e5" stroke-width="1.5" />
            <circle cx="80" cy="28" r="2.2" fill="#ffffff" stroke="#4f46e5" stroke-width="1.5" />
            <circle cx="40" cy="42" r="2.2" fill="#ffffff" stroke="#4f46e5" stroke-width="1.5" />
            <circle cx="80" cy="42" r="2.2" fill="#ffffff" stroke="#4f46e5" stroke-width="1.5" />
            <rect x="40" y="50" width="10" height="10" rx="2.5" fill="#4f46e5" />
            <path d="M43 55l2 2 3.5-4" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
            <rect x="54" y="53" width="24" height="4" rx="2" fill="#cbd5e1" />
          </svg>
        </div>

        <h1 class="welcome-title">{{ themeStore.isPixel ? 'MPDF 复古像素表单工坊' : 'MPDF PDF 表单工作台' }}</h1>
        <p class="welcome-desc">
          打开或拖放本地 PDF 文档，在画布中可视化拖拽排版、实时检查属性并内嵌中文字体导出
        </p>
      </div>

      <!-- 拖拽上传区 -->
      <div
        class="dropzone"
        :class="{ dragging: isDragging }"
        @dragover="onDragOver"
        @dragleave="onDragLeave"
        @drop="onDrop"
        @click="emit('openPdf')"
      >
        <div class="drop-icon">
          <el-icon :size="24"><UploadFilled /></el-icon>
        </div>
        <div class="drop-text">将 PDF 文件拖放到此处，或点击浏览本地文件</div>
        <button type="button" class="studio-btn primary-cta" @click.stop="emit('openPdf')">
          选择本地 PDF 文件
        </button>
      </div>

      <!-- 三大特性卡片 -->
      <div class="feature-grid">
        <div class="feature-card">
          <div class="feature-title">可视化拖拽排版</div>
          <div class="feature-desc">8 控制点精准缩放、方向键微调与图层树联动定位</div>
        </div>
        <div class="feature-card">
          <div class="feature-title">右侧实时检查器</div>
          <div class="feature-desc">所见即所得调整字段名称、字体、色彩与校验标记</div>
        </div>
        <div class="feature-card">
          <div class="feature-title">中文字体完整导出</div>
          <div class="feature-desc">内置思源黑体 / 宋体与本地系统字体嵌入写回 PDF</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.welcome-state {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  overflow: auto;
  background-color: var(--bg-canvas);
  background-image: var(--canvas-pattern);
  background-size: var(--canvas-pattern-size);
}

.welcome-card {
  width: 100%;
  max-width: 680px;
  background: var(--bg-card);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
  padding: 36px 40px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.hero-top {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 12px;
  border-radius: var(--radius-pill);
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: 16px;
}

.badge-dot {
  width: 7px;
  height: 7px;
  border-radius: var(--radius-pill);
  background: var(--accent);
}

.hero-illustration {
  margin-bottom: 12px;
}

.modern-illus {
  width: 120px;
  height: 84px;
}

.pixel-illus {
  width: 96px;
  height: 72px;
}

.welcome-title {
  font-size: 24px;
  font-weight: 800;
  color: var(--text-primary);
  margin-bottom: 8px;
}

.welcome-desc {
  font-size: 13px;
  color: var(--text-muted);
  max-width: 460px;
  line-height: 1.6;
}

.dropzone {
  border: 2px dashed var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--bg-panel);
  padding: 28px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.dropzone:hover,
.dropzone.dragging {
  border-color: var(--accent);
  background: var(--bg-active);
}

.drop-icon {
  width: 46px;
  height: 46px;
  border-radius: var(--radius-md);
  background: var(--accent-soft);
  color: var(--accent);
  border: var(--border-width) solid var(--accent-border);
  display: flex;
  align-items: center;
  justify-content: center;
}

.drop-text {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
}

.primary-cta {
  height: 36px;
  padding: 0 20px;
  font-size: 13px;
  font-weight: 700;
  font-family: inherit;
  background: var(--accent);
  color: var(--accent-fg);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-btn);
  cursor: pointer;
}

.primary-cta:hover {
  background: var(--accent-hover);
}

.feature-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.feature-card {
  padding: 14px;
  background: var(--bg-panel);
  border: var(--border-width) solid var(--border-color);
  border-radius: var(--radius-md);
}

.feature-title {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-primary);
  margin-bottom: 4px;
}

.feature-desc {
  font-size: 11px;
  line-height: 1.5;
  color: var(--text-muted);
}

@media (max-width: 640px) {
  .welcome-card {
    padding: 24px 20px;
  }

  .feature-grid {
    grid-template-columns: 1fr;
  }
}
</style>
