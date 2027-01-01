<template>
  <div class="link-page">
    <div class="page-head">
      <div>
        <h1>链接管理</h1>
        <p>统一查看、复制、重新生成和撤销公开收件链接。</p>
      </div>
      <el-button :loading="loading" @click="loadLinks(page)">
        <Icon icon="ri:refresh-line" />
        <span>刷新</span>
      </el-button>
    </div>

    <el-card shadow="never" class="link-card">
      <div class="toolbar">
        <el-input
          v-model="search"
          clearable
          class="search-input"
          placeholder="搜索邮箱地址"
          @keyup.enter="loadLinks(1)"
          @clear="loadLinks(1)"
        >
          <template #prefix><Icon icon="ri:search-line" /></template>
        </el-input>
        <el-button type="primary" @click="loadLinks(1)">搜索</el-button>
      </div>

      <el-table v-loading="loading" :data="rows" row-key="alias" class="link-table">
        <el-table-column prop="alias" label="邮箱" min-width="230" show-overflow-tooltip />
        <el-table-column label="公开收件链接" min-width="340" show-overflow-tooltip>
          <template #default="{ row }">
            <el-link v-if="row.url" :href="row.url" target="_blank" type="primary">{{ row.url }}</el-link>
            <span v-else class="muted">历史链接需重新生成</span>
          </template>
        </el-table-column>
        <el-table-column prop="createdAt" label="创建时间" width="185" />
        <el-table-column label="最后访问" width="185">
          <template #default="{ row }">{{ row.lastAccessAt || '—' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="245" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" :disabled="!row.url" @click="copyLink(row)">复制</el-button>
            <el-button link type="warning" @click="rotateLink(row)">重新生成</el-button>
            <el-button link type="danger" @click="revokeLink(row)">撤销</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-empty v-if="!loading && rows.length === 0" description="暂无公开收件链接" />
      <div v-if="total > 0" class="pagination-wrap">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          layout="total, prev, pager, next"
          :total="total"
          @current-change="loadLinks"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { Icon } from '@iconify/vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  listManagedPublicInboxLinks,
  rotatePublicInboxLink,
  revokePublicInboxLink
} from '@/request/setting.js'

const rows = ref([])
const search = ref('')
const page = ref(1)
const pageSize = ref(30)
const total = ref(0)
const loading = ref(false)

async function loadLinks(targetPage = 1) {
  loading.value = true
  try {
    const data = await listManagedPublicInboxLinks({
      page: targetPage,
      size: pageSize.value,
      search: search.value.trim()
    })
    rows.value = data?.links || []
    total.value = Number(data?.total || 0)
    page.value = Number(data?.page || targetPage)
  } finally {
    loading.value = false
  }
}

async function copyLink(row) {
  if (!row.url) return
  try {
    await navigator.clipboard.writeText(row.url)
    ElMessage.success('链接已复制')
  } catch {
    ElMessage.error('复制失败，请手动复制')
  }
}

async function rotateLink(row) {
  await ElMessageBox.confirm('重新生成后旧链接会立即失效，是否继续？', '确认操作', {
    type: 'warning',
    confirmButtonText: '重新生成',
    cancelButtonText: '取消'
  })
  const data = await rotatePublicInboxLink(row.alias)
  row.url = data.url
  row.createdAt = new Date().toISOString()
  row.lastAccessAt = null
  ElMessage.success('链接已重新生成')
}

async function revokeLink(row) {
  await ElMessageBox.confirm('撤销后此公开链接将无法访问，邮箱账户和邮件不会删除。', '确认撤销', {
    type: 'warning',
    confirmButtonText: '撤销链接',
    cancelButtonText: '取消'
  })
  await revokePublicInboxLink(row.alias)
  const nextPage = rows.value.length === 1 && page.value > 1 ? page.value - 1 : page.value
  ElMessage.success('链接已撤销')
  await loadLinks(nextPage)
}

onMounted(() => loadLinks())
</script>

<style scoped lang="scss">
.link-page {
  height: 100%;
  padding: 24px;
  overflow: auto;
  box-sizing: border-box;
  background: var(--main-background, #f6f8fb);
}

.page-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 0 auto 18px;
  max-width: 1440px;

  h1 { margin: 0 0 6px; font-size: 24px; color: var(--main-text-color, #1f2328); }
  p { margin: 0; color: #87909d; font-size: 14px; }
}

.link-card { max-width: 1440px; margin: 0 auto; border-radius: 10px; }
.toolbar { display: flex; gap: 10px; margin-bottom: 16px; }
.search-input { max-width: 360px; }
.link-table { width: 100%; }
.muted { color: #a1a8b3; }
.pagination-wrap { display: flex; justify-content: flex-end; padding-top: 18px; }

@media (max-width: 900px) {
  .link-page { padding: 14px; }
  .page-head { align-items: flex-start; }
  .link-table :deep(.el-table__fixed-right) { display: none; }
}
</style>
