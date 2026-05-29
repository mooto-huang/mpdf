# 字体文件说明

为支持 PDF 导出中文字符，请将 **思源黑体** 字体文件放到本目录，支持以下任意文件名：

- `public/fonts/SourceHanSansSC-Regular.otf`
- `public/fonts/SourceHanSansSC-Regular.ttf`

导出时应用会自动加载该字体并嵌入到 PDF 中，若字体文件不是有效 OTF/TTF（比如误放了 HTML 或其他文件），会提示字体格式无效。

> 若路径或文件名不匹配，导出会提示未加载到有效字体文件。
