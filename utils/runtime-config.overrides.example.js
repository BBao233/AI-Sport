// 可提交的环境覆盖模板（只有 ENV / 公开域名，不含密钥）。
// 仓库已带 utils/runtime-config.overrides.js；改环境时编辑那个文件即可。
// 若误删，复制本文件为 runtime-config.overrides.js。
module.exports = {
  ENV: 'development', // 上线改为 'production'
  productionBase: 'https://api.your-domain.com',
}
