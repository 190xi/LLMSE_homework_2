const { ipcRenderer } = require('electron');
const fs = require('fs');
const path = require('path');

class WatermarkApp {
    constructor() {
        this.images = [];
        this.currentImageIndex = -1;
        this.canvas = null;
        this.ctx = null;
        this.originalImageData = null;
        this.watermarkSettings = this.getDefaultSettings();
        this.watermarkImage = null;
        this.isDragging = false;
        this.dragOffset = { x: 0, y: 0 };
        this.scale = 1;
        this.outputPath = '';
        this.templates = [];

        this.initializeElements();
        this.bindEvents();
        this.loadConfig();
        this.loadTemplates();
    }

    getDefaultSettings() {
        return {
            type: 'text',
            text: {
                content: '水印文字',
                fontFamily: 'Microsoft YaHei',
                fontSize: 48,
                color: '#ffffff',
                hasStroke: false,
                strokeColor: '#000000',
                strokeWidth: 2,
                bold: false,
                italic: false,
                hasShadow: false,
                shadowColor: '#000000',
                shadowOffsetX: 3,
                shadowOffsetY: 3,
                shadowBlur: 5
            },
            image: {
                path: '',
                scale: 100
            },
            position: {
                preset: 'bottom-right',
                x: 0,
                y: 0,
                offsetX: -20,
                offsetY: -20
            },
            style: {
                opacity: 80,
                rotation: 0,
                scaleX: 1,
                scaleY: 1
            },
            export: {
                format: 'jpeg',
                quality: 90,
                resizeMode: 'none',
                targetWidth: 1920,
                targetHeight: 1080,
                scalePercentage: 100,
                customWidth: 1920,
                customHeight: 1080,
                keepAspectRatio: true,
                namingRule: 'original',
                namingText: ''
            }
        };
    }

    initializeElements() {
        this.canvas = document.getElementById('preview-canvas');
        this.ctx = this.canvas.getContext('2d');

        // 获取所有需要的DOM元素
        this.elements = {
            importImages: document.getElementById('import-images'),
            importFolder: document.getElementById('import-folder'),
            clearAll: document.getElementById('clear-all'),
            fileList: document.getElementById('file-list'),
            dropZone: document.getElementById('drop-zone'),
            noImage: document.getElementById('no-image'),

            // 水印类型
            watermarkType: document.querySelectorAll('input[name="watermark-type"]'),
            textControls: document.getElementById('text-controls'),
            imageControls: document.getElementById('image-controls'),

            // 文本控制
            textContent: document.getElementById('text-content'),
            fontFamily: document.getElementById('font-family'),
            loadSystemFonts: document.getElementById('load-system-fonts'),
            fontSize: document.getElementById('font-size'),
            fontSizeValue: document.getElementById('font-size-value'),
            fontBold: document.getElementById('font-bold'),
            fontItalic: document.getElementById('font-italic'),
            textColor: document.getElementById('text-color'),
            textStroke: document.getElementById('text-stroke'),
            strokeColor: document.getElementById('stroke-color'),
            strokeWidth: document.getElementById('stroke-width'),
            strokeWidthValue: document.getElementById('stroke-width-value'),
            textShadow: document.getElementById('text-shadow'),
            shadowControls: document.getElementById('shadow-controls'),
            shadowColor: document.getElementById('shadow-color'),
            shadowOffsetX: document.getElementById('shadow-offset-x'),
            shadowOffsetXValue: document.getElementById('shadow-offset-x-value'),
            shadowOffsetY: document.getElementById('shadow-offset-y'),
            shadowOffsetYValue: document.getElementById('shadow-offset-y-value'),
            shadowBlur: document.getElementById('shadow-blur'),
            shadowBlurValue: document.getElementById('shadow-blur-value'),

            // 图片控制
            selectWatermark: document.getElementById('select-watermark'),
            watermarkPreview: document.getElementById('watermark-preview'),
            imageScale: document.getElementById('image-scale'),
            imageScaleValue: document.getElementById('image-scale-value'),

            // 位置控制
            positionButtons: document.querySelectorAll('.pos-btn'),
            offsetX: document.getElementById('offset-x'),
            offsetXValue: document.getElementById('offset-x-value'),
            offsetY: document.getElementById('offset-y'),
            offsetYValue: document.getElementById('offset-y-value'),

            // 样式控制
            opacity: document.getElementById('opacity'),
            opacityValue: document.getElementById('opacity-value'),
            rotation: document.getElementById('rotation'),
            rotationValue: document.getElementById('rotation-value'),

            // 导出设置
            outputFormat: document.getElementById('output-format'),
            jpegQuality: document.getElementById('jpeg-quality'),
            jpegQualityValue: document.getElementById('jpeg-quality-value'),
            jpegQualityGroup: document.getElementById('jpeg-quality-group'),
            resizeMode: document.getElementById('resize-mode'),
            resizeControls: document.getElementById('resize-controls'),
            targetWidth: document.getElementById('target-width'),
            targetHeight: document.getElementById('target-height'),
            scalePercentage: document.getElementById('scale-percentage'),
            scalePercentageValue: document.getElementById('scale-percentage-value'),
            customWidth: document.getElementById('custom-width'),
            customHeight: document.getElementById('custom-height'),
            keepAspectRatio: document.getElementById('keep-aspect-ratio'),
            namingRule: document.getElementById('naming-rule'),
            namingText: document.getElementById('naming-text'),
            selectOutput: document.getElementById('select-output'),
            outputPath: document.getElementById('output-path'),
            exportAll: document.getElementById('export-all'),

            // 模板管理
            saveTemplate: document.getElementById('save-template'),
            templateSelect: document.getElementById('template-select'),
            deleteTemplate: document.getElementById('delete-template'),

            // 缩放控制
            zoomFit: document.getElementById('zoom-fit'),
            zoom100: document.getElementById('zoom-100'),
            zoomLevel: document.getElementById('zoom-level'),

            // 进度条
            progressBar: document.getElementById('progress-bar'),
            progressFill: document.querySelector('.progress-fill'),
            progressText: document.querySelector('.progress-text')
        };

        // 初始化高级交互
        this.watermarkBounds = { x: 0, y: 0, width: 0, height: 0 };
        this.isWatermarkSelected = false;
        this.dragMode = 'none'; // none, move, rotate, scale
        this.dragStart = { x: 0, y: 0 };
        this.initialRotation = 0;
        this.initialScale = { x: 1, y: 1 };
    }

    bindEvents() {
        // 文件导入
        this.elements.importImages.addEventListener('click', () => this.importImages());
        this.elements.importFolder.addEventListener('click', () => this.importFolder());
        this.elements.clearAll.addEventListener('click', () => this.clearAll());

        // 拖拽支持
        this.setupDropZone();

        // 水印类型切换
        this.elements.watermarkType.forEach(radio => {
            radio.addEventListener('change', (e) => this.switchWatermarkType(e.target.value));
        });

        // 文本控制事件
        this.elements.textContent.addEventListener('input', () => this.updatePreview());
        this.elements.fontFamily.addEventListener('change', () => this.updatePreview());
        this.elements.loadSystemFonts.addEventListener('click', () => this.loadSystemFonts());
        this.elements.fontSize.addEventListener('input', (e) => {
            this.elements.fontSizeValue.textContent = e.target.value + 'px';
            this.updatePreview();
        });
        this.elements.fontBold.addEventListener('change', () => this.updatePreview());
        this.elements.fontItalic.addEventListener('change', () => this.updatePreview());
        this.elements.textColor.addEventListener('change', () => this.updatePreview());
        this.elements.textStroke.addEventListener('change', () => this.updatePreview());
        this.elements.strokeColor.addEventListener('change', () => this.updatePreview());
        this.elements.strokeWidth.addEventListener('input', (e) => {
            this.elements.strokeWidthValue.textContent = e.target.value + 'px';
            this.updatePreview();
        });

        // 阴影控制事件
        this.elements.textShadow.addEventListener('change', (e) => {
            this.elements.shadowControls.style.display = e.target.checked ? 'block' : 'none';
            this.updatePreview();
        });
        this.elements.shadowColor.addEventListener('change', () => this.updatePreview());
        this.elements.shadowOffsetX.addEventListener('input', (e) => {
            this.elements.shadowOffsetXValue.textContent = e.target.value + 'px';
            this.updatePreview();
        });
        this.elements.shadowOffsetY.addEventListener('input', (e) => {
            this.elements.shadowOffsetYValue.textContent = e.target.value + 'px';
            this.updatePreview();
        });
        this.elements.shadowBlur.addEventListener('input', (e) => {
            this.elements.shadowBlurValue.textContent = e.target.value + 'px';
            this.updatePreview();
        });

        // 图片水印控制
        this.elements.selectWatermark.addEventListener('click', () => this.selectWatermarkImage());
        this.elements.imageScale.addEventListener('input', (e) => {
            this.elements.imageScaleValue.textContent = e.target.value + '%';
            this.updatePreview();
        });

        // 位置控制
        this.elements.positionButtons.forEach(btn => {
            btn.addEventListener('click', (e) => this.setPosition(e.target.dataset.position));
        });
        this.elements.offsetX.addEventListener('input', (e) => {
            this.elements.offsetXValue.textContent = e.target.value + 'px';
            this.updatePreview();
        });
        this.elements.offsetY.addEventListener('input', (e) => {
            this.elements.offsetYValue.textContent = e.target.value + 'px';
            this.updatePreview();
        });

        // 样式控制
        this.elements.opacity.addEventListener('input', (e) => {
            this.elements.opacityValue.textContent = e.target.value + '%';
            this.updatePreview();
        });
        this.elements.rotation.addEventListener('input', (e) => {
            this.elements.rotationValue.textContent = e.target.value + '°';
            this.updatePreview();
        });

        // 导出设置
        this.elements.outputFormat.addEventListener('change', (e) => {
            this.elements.jpegQualityGroup.style.display = e.target.value === 'jpeg' ? 'block' : 'none';
        });
        this.elements.jpegQuality.addEventListener('input', (e) => {
            this.elements.jpegQualityValue.textContent = e.target.value + '%';
        });
        this.elements.resizeMode.addEventListener('change', (e) => this.updateResizeControls(e.target.value));
        this.elements.scalePercentage.addEventListener('input', (e) => {
            this.elements.scalePercentageValue.textContent = e.target.value + '%';
        });
        this.elements.keepAspectRatio.addEventListener('change', (e) => this.handleAspectRatioChange(e.target.checked));
        this.elements.namingRule.addEventListener('change', (e) => {
            const showText = e.target.value !== 'original';
            this.elements.namingText.style.display = showText ? 'block' : 'none';
        });
        this.elements.selectOutput.addEventListener('click', () => this.selectOutputFolder());
        this.elements.exportAll.addEventListener('click', () => this.exportAllImages());

        // 缩放控制
        this.elements.zoomFit.addEventListener('click', () => this.zoomToFit());
        this.elements.zoom100.addEventListener('click', () => this.zoomTo100());

        // Canvas事件 - 高级交互
        this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
        this.canvas.addEventListener('mouseup', (e) => this.onMouseUp(e));
        this.canvas.addEventListener('wheel', (e) => this.onWheel(e));
        this.canvas.addEventListener('dblclick', (e) => this.onDoubleClick(e));

        // 模板管理
        this.elements.saveTemplate.addEventListener('click', () => this.saveTemplate());
        this.elements.templateSelect.addEventListener('change', (e) => this.loadTemplate(e.target.value));
        this.elements.deleteTemplate.addEventListener('click', () => this.deleteTemplate());

        // 窗口关闭时保存配置
        window.addEventListener('beforeunload', () => this.saveConfig());

        // 键盘快捷键
        window.addEventListener('keydown', (e) => this.handleKeyDown(e));
    }

    setupDropZone() {
        const dropZone = this.elements.dropZone;

        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, this.preventDefaults);
            document.body.addEventListener(eventName, this.preventDefaults);
        });

        ['dragenter', 'dragover'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => dropZone.classList.add('dragover'));
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => dropZone.classList.remove('dragover'));
        });

        dropZone.addEventListener('drop', (e) => this.handleDrop(e));
    }

    preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    async handleDrop(e) {
        const dt = e.dataTransfer;
        const files = [...dt.files];

        const imageFiles = files.filter(file =>
            file.type.startsWith('image/') &&
            /\.(jpg|jpeg|png|bmp|tiff|tif)$/i.test(file.name)
        );

        if (imageFiles.length > 0) {
            for (const file of imageFiles) {
                await this.addImage(file.path);
            }
            this.updateFileList();
            if (this.images.length > 0 && this.currentImageIndex === -1) {
                this.selectImage(0);
            }
        }
    }

    async importImages() {
        const result = await ipcRenderer.invoke('select-images');
        if (!result.canceled && result.filePaths) {
            for (const filePath of result.filePaths) {
                await this.addImage(filePath);
            }
            this.updateFileList();
            if (this.images.length > 0 && this.currentImageIndex === -1) {
                this.selectImage(0);
            }
        }
    }

    async importFolder() {
        const result = await ipcRenderer.invoke('select-folder');
        if (!result.canceled && result.filePaths && result.filePaths.length > 0) {
            const folderPath = result.filePaths[0];
            const imageFiles = await ipcRenderer.invoke('get-folder-images', folderPath);

            for (const filePath of imageFiles) {
                await this.addImage(filePath);
            }
            this.updateFileList();
            if (this.images.length > 0 && this.currentImageIndex === -1) {
                this.selectImage(0);
            }
        }
    }

    async addImage(filePath) {
        try {
            const stats = fs.statSync(filePath);
            const sizeInMB = (stats.size / (1024 * 1024)).toFixed(2);

            // 创建图片对象以获取尺寸
            const img = new Image();
            return new Promise((resolve) => {
                img.onload = () => {
                    const imageInfo = {
                        path: filePath,
                        name: path.basename(filePath),
                        size: sizeInMB + ' MB',
                        width: img.width,
                        height: img.height,
                        thumbnail: this.createThumbnail(img)
                    };
                    this.images.push(imageInfo);
                    resolve();
                };
                img.src = 'file://' + filePath;
            });
        } catch (error) {
            console.error('Error adding image:', error);
        }
    }

    createThumbnail(img) {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const size = 40;

        canvas.width = size;
        canvas.height = size;

        const scale = Math.min(size / img.width, size / img.height);
        const scaledWidth = img.width * scale;
        const scaledHeight = img.height * scale;
        const x = (size - scaledWidth) / 2;
        const y = (size - scaledHeight) / 2;

        ctx.fillStyle = '#f0f0f0';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, x, y, scaledWidth, scaledHeight);

        return canvas.toDataURL();
    }

    updateFileList() {
        const fileList = this.elements.fileList;
        fileList.innerHTML = '';

        if (this.images.length === 0) {
            fileList.appendChild(this.elements.dropZone);
            return;
        }

        this.images.forEach((image, index) => {
            const fileItem = document.createElement('div');
            fileItem.className = `file-item ${index === this.currentImageIndex ? 'active' : ''}`;
            fileItem.innerHTML = `
                <img src="${image.thumbnail}" class="file-thumbnail" alt="${image.name}">
                <div class="file-info">
                    <div class="file-name" title="${image.name}">${image.name}</div>
                    <div class="file-size">${image.size}</div>
                </div>
                <button class="file-remove" onclick="app.removeImage(${index})">&times;</button>
            `;

            fileItem.addEventListener('click', () => this.selectImage(index));
            fileList.appendChild(fileItem);
        });
    }

    selectImage(index) {
        if (index < 0 || index >= this.images.length) return;

        this.currentImageIndex = index;
        this.loadCurrentImage();
        this.updateFileList();
    }

    removeImage(index) {
        this.images.splice(index, 1);

        if (this.currentImageIndex === index) {
            this.currentImageIndex = this.images.length > 0 ?
                (index < this.images.length ? index : this.images.length - 1) : -1;
        } else if (this.currentImageIndex > index) {
            this.currentImageIndex--;
        }

        this.updateFileList();

        if (this.currentImageIndex >= 0) {
            this.loadCurrentImage();
        } else {
            this.clearPreview();
        }
    }

    clearAll() {
        this.images = [];
        this.currentImageIndex = -1;
        this.updateFileList();
        this.clearPreview();
    }

    async loadCurrentImage() {
        if (this.currentImageIndex < 0 || this.currentImageIndex >= this.images.length) {
            this.clearPreview();
            return;
        }

        const currentImage = this.images[this.currentImageIndex];
        const img = new Image();

        img.onload = () => {
            this.originalImageData = img;
            this.canvas.width = img.width;
            this.canvas.height = img.height;
            this.elements.noImage.style.display = 'none';
            this.canvas.style.display = 'block';

            this.updatePreview();
            this.zoomToFit();
        };

        img.src = 'file://' + currentImage.path;
    }

    clearPreview() {
        this.elements.noImage.style.display = 'block';
        this.canvas.style.display = 'none';
        this.originalImageData = null;
    }

    switchWatermarkType(type) {
        this.watermarkSettings.type = type;

        if (type === 'text') {
            this.elements.textControls.style.display = 'block';
            this.elements.imageControls.style.display = 'none';
        } else {
            this.elements.textControls.style.display = 'none';
            this.elements.imageControls.style.display = 'block';
        }

        this.updatePreview();
    }

    async selectWatermarkImage() {
        const result = await ipcRenderer.invoke('select-watermark-image');
        if (!result.canceled && result.filePaths && result.filePaths.length > 0) {
            const imagePath = result.filePaths[0];
            this.watermarkSettings.image.path = imagePath;

            const img = new Image();
            img.onload = () => {
                this.watermarkImage = img;
                this.elements.watermarkPreview.innerHTML = `<img src="file://${imagePath}" alt="水印预览">`;
                this.updatePreview();
            };
            img.src = 'file://' + imagePath;
        }
    }

    setPosition(position) {
        this.watermarkSettings.position.preset = position;

        // 更新按钮样式
        this.elements.positionButtons.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.position === position);
        });

        this.updatePreview();
    }

    updatePreview() {
        if (!this.originalImageData) return;

        // 收集当前设置
        this.collectSettings();

        // 清空canvas
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // 绘制原图
        this.ctx.drawImage(this.originalImageData, 0, 0);

        // 绘制水印
        this.drawWatermark();
    }

    collectSettings() {
        const settings = this.watermarkSettings;

        // 文本设置
        settings.text.content = this.elements.textContent.value;
        settings.text.fontFamily = this.elements.fontFamily.value;
        settings.text.fontSize = parseInt(this.elements.fontSize.value);
        settings.text.bold = this.elements.fontBold.checked;
        settings.text.italic = this.elements.fontItalic.checked;
        settings.text.color = this.elements.textColor.value;
        settings.text.hasStroke = this.elements.textStroke.checked;
        settings.text.strokeColor = this.elements.strokeColor.value;
        settings.text.strokeWidth = parseInt(this.elements.strokeWidth.value);
        settings.text.hasShadow = this.elements.textShadow.checked;
        settings.text.shadowColor = this.elements.shadowColor.value;
        settings.text.shadowOffsetX = parseInt(this.elements.shadowOffsetX.value);
        settings.text.shadowOffsetY = parseInt(this.elements.shadowOffsetY.value);
        settings.text.shadowBlur = parseInt(this.elements.shadowBlur.value);

        // 图片设置
        settings.image.scale = parseInt(this.elements.imageScale.value);

        // 位置设置
        settings.position.offsetX = parseInt(this.elements.offsetX.value);
        settings.position.offsetY = parseInt(this.elements.offsetY.value);

        // 样式设置
        settings.style.opacity = parseInt(this.elements.opacity.value);
        settings.style.rotation = parseInt(this.elements.rotation.value);

        // 导出设置
        settings.export.format = this.elements.outputFormat.value;
        settings.export.quality = parseInt(this.elements.jpegQuality.value);
        settings.export.resizeMode = this.elements.resizeMode.value;
        settings.export.targetWidth = parseInt(this.elements.targetWidth.value);
        settings.export.targetHeight = parseInt(this.elements.targetHeight.value);
        settings.export.scalePercentage = parseInt(this.elements.scalePercentage.value);
        settings.export.customWidth = parseInt(this.elements.customWidth.value);
        settings.export.customHeight = parseInt(this.elements.customHeight.value);
        settings.export.keepAspectRatio = this.elements.keepAspectRatio.checked;
        settings.export.namingRule = this.elements.namingRule.value;
        settings.export.namingText = this.elements.namingText.value;
    }

    drawWatermark() {
        const settings = this.watermarkSettings;
        const canvas = this.canvas;
        const ctx = this.ctx;

        ctx.save();

        // 设置全局透明度
        ctx.globalAlpha = settings.style.opacity / 100;

        // 计算水印位置
        const pos = this.calculateWatermarkPosition();

        // 移动到水印位置并旋转
        ctx.translate(pos.x, pos.y);
        ctx.rotate(settings.style.rotation * Math.PI / 180);

        if (settings.type === 'text') {
            this.drawTextWatermark(ctx, settings.text);
        } else if (settings.type === 'image' && this.watermarkImage) {
            this.drawImageWatermark(ctx, settings.image);
        }

        ctx.restore();
    }

    calculateWatermarkPosition() {
        const settings = this.watermarkSettings;
        const canvas = this.canvas;
        const preset = settings.position.preset;
        let x = 0, y = 0;

        // 获取水印尺寸
        let watermarkWidth = 0, watermarkHeight = 0;

        if (settings.type === 'text') {
            const font = `${settings.text.fontSize}px ${settings.text.fontFamily}`;
            this.ctx.font = font;
            const metrics = this.ctx.measureText(settings.text.content);
            watermarkWidth = metrics.width;
            watermarkHeight = settings.text.fontSize;
        } else if (this.watermarkImage) {
            const scale = settings.image.scale / 100;
            watermarkWidth = this.watermarkImage.width * scale;
            watermarkHeight = this.watermarkImage.height * scale;
        }

        // 根据预设位置计算基础坐标
        switch (preset) {
            case 'top-left':
                x = watermarkWidth / 2;
                y = watermarkHeight / 2;
                break;
            case 'top-center':
                x = canvas.width / 2;
                y = watermarkHeight / 2;
                break;
            case 'top-right':
                x = canvas.width - watermarkWidth / 2;
                y = watermarkHeight / 2;
                break;
            case 'center-left':
                x = watermarkWidth / 2;
                y = canvas.height / 2;
                break;
            case 'center':
                x = canvas.width / 2;
                y = canvas.height / 2;
                break;
            case 'center-right':
                x = canvas.width - watermarkWidth / 2;
                y = canvas.height / 2;
                break;
            case 'bottom-left':
                x = watermarkWidth / 2;
                y = canvas.height - watermarkHeight / 2;
                break;
            case 'bottom-center':
                x = canvas.width / 2;
                y = canvas.height - watermarkHeight / 2;
                break;
            case 'bottom-right':
                x = canvas.width - watermarkWidth / 2;
                y = canvas.height - watermarkHeight / 2;
                break;
        }

        // 添加偏移
        x += settings.position.offsetX;
        y += settings.position.offsetY;

        return { x, y };
    }

    drawTextWatermark(ctx, textSettings) {
        const fontWeight = textSettings.bold ? 'bold' : 'normal';
        const fontStyle = textSettings.italic ? 'italic' : 'normal';
        const font = `${fontStyle} ${fontWeight} ${textSettings.fontSize}px ${textSettings.fontFamily}`;

        ctx.font = font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const text = textSettings.content;

        // 应用缩放
        const scaleX = this.watermarkSettings.style.scaleX || 1;
        const scaleY = this.watermarkSettings.style.scaleY || 1;
        ctx.scale(scaleX, scaleY);

        // 绘制阴影
        if (textSettings.hasShadow) {
            ctx.shadowColor = textSettings.shadowColor;
            ctx.shadowOffsetX = textSettings.shadowOffsetX;
            ctx.shadowOffsetY = textSettings.shadowOffsetY;
            ctx.shadowBlur = textSettings.shadowBlur;
        }

        // 绘制描边
        if (textSettings.hasStroke) {
            ctx.strokeStyle = textSettings.strokeColor;
            ctx.lineWidth = textSettings.strokeWidth;
            ctx.strokeText(text, 0, 0);
        }

        // 绘制文字
        ctx.fillStyle = textSettings.color;
        ctx.fillText(text, 0, 0);

        // 重置阴影
        ctx.shadowColor = 'transparent';
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.shadowBlur = 0;
    }

    drawImageWatermark(ctx, imageSettings) {
        if (!this.watermarkImage) return;

        const scale = imageSettings.scale / 100;
        const width = this.watermarkImage.width * scale;
        const height = this.watermarkImage.height * scale;

        ctx.drawImage(
            this.watermarkImage,
            -width / 2,
            -height / 2,
            width,
            height
        );
    }

    // 加载系统字体
    async loadSystemFonts() {
        try {
            // 检查浏览器是否支持字体访问API
            if ('queryLocalFonts' in window) {
                const fonts = await window.queryLocalFonts();
                const fontSelect = this.elements.fontFamily;

                // 清除现有选项
                const customOptions = Array.from(fontSelect.options).filter(option => option.dataset.custom);
                customOptions.forEach(option => option.remove());

                // 添加系统字体
                const uniqueFonts = [...new Set(fonts.map(font => font.family))];
                uniqueFonts.sort().forEach(fontFamily => {
                    const option = document.createElement('option');
                    option.value = fontFamily;
                    option.textContent = fontFamily;
                    option.dataset.custom = 'true';
                    fontSelect.appendChild(option);
                });

                this.showToast('系统字体加载完成', 'success');
            } else {
                this.showToast('浏览器不支持系统字体访问', 'warning');
            }
        } catch (error) {
            console.error('Error loading system fonts:', error);
            this.showToast('加载系统字体失败', 'error');
        }
    }

    // 更新尺寸调整控件显示
    updateResizeControls(mode) {
        const controls = this.elements.resizeControls;
        const widthControl = document.getElementById('width-control');
        const heightControl = document.getElementById('height-control');
        const percentageControl = document.getElementById('percentage-control');
        const customControl = document.getElementById('custom-control');

        // 隐藏所有控件
        [widthControl, heightControl, percentageControl, customControl].forEach(ctrl => {
            if (ctrl) ctrl.style.display = 'none';
        });

        switch (mode) {
            case 'none':
                controls.style.display = 'none';
                break;
            case 'width':
                controls.style.display = 'block';
                if (widthControl) widthControl.style.display = 'block';
                break;
            case 'height':
                controls.style.display = 'block';
                if (heightControl) heightControl.style.display = 'block';
                break;
            case 'percentage':
                controls.style.display = 'block';
                if (percentageControl) percentageControl.style.display = 'block';
                break;
            case 'custom':
                controls.style.display = 'block';
                if (customControl) customControl.style.display = 'block';
                break;
        }
    }

    // 处理宽高比变化
    handleAspectRatioChange(keepRatio) {
        if (!keepRatio) return;

        const width = parseInt(this.elements.customWidth.value);
        const height = parseInt(this.elements.customHeight.value);

        // 存储当前宽高比
        this.aspectRatio = width / height;
    }

    // 键盘快捷键处理
    handleKeyDown(e) {
        if (!this.isWatermarkSelected) return;

        const step = e.shiftKey ? 10 : 1;

        switch (e.key) {
            case 'ArrowLeft':
                e.preventDefault();
                this.watermarkSettings.position.offsetX -= step;
                this.elements.offsetX.value = this.watermarkSettings.position.offsetX;
                this.elements.offsetXValue.textContent = this.watermarkSettings.position.offsetX + 'px';
                this.updatePreview();
                break;
            case 'ArrowRight':
                e.preventDefault();
                this.watermarkSettings.position.offsetX += step;
                this.elements.offsetX.value = this.watermarkSettings.position.offsetX;
                this.elements.offsetXValue.textContent = this.watermarkSettings.position.offsetX + 'px';
                this.updatePreview();
                break;
            case 'ArrowUp':
                e.preventDefault();
                this.watermarkSettings.position.offsetY -= step;
                this.elements.offsetY.value = this.watermarkSettings.position.offsetY;
                this.elements.offsetYValue.textContent = this.watermarkSettings.position.offsetY + 'px';
                this.updatePreview();
                break;
            case 'ArrowDown':
                e.preventDefault();
                this.watermarkSettings.position.offsetY += step;
                this.elements.offsetY.value = this.watermarkSettings.position.offsetY;
                this.elements.offsetYValue.textContent = this.watermarkSettings.position.offsetY + 'px';
                this.updatePreview();
                break;
            case 'Delete':
                e.preventDefault();
                this.isWatermarkSelected = false;
                this.updatePreview();
                break;
        }
    }

    // 双击事件处理
    onDoubleClick(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / this.scale;
        const y = (e.clientY - rect.top) / this.scale;

        if (this.isPointInWatermark(x, y)) {
            // 双击水印时打开编辑对话框
            if (this.watermarkSettings.type === 'text') {
                const newText = prompt('编辑水印文字:', this.watermarkSettings.text.content);
                if (newText !== null) {
                    this.watermarkSettings.text.content = newText;
                    this.elements.textContent.value = newText;
                    this.updatePreview();
                }
            }
        }
    // 鼠标事件处理 - 高级交互版本
    onMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / this.scale;
        const y = (e.clientY - rect.top) / this.scale;

        // 检查是否点击在水印上
        if (this.isPointInWatermark(x, y)) {
            this.isWatermarkSelected = true;
            this.isDragging = true;

            // 确定拖拽模式
            const controlPoint = this.getControlPointAt(x, y);
            if (controlPoint) {
                this.dragMode = controlPoint.type;
            } else {
                this.dragMode = 'move';
            }

            const pos = this.calculateWatermarkPosition();
            this.dragOffset.x = x - pos.x;
            this.dragOffset.y = y - pos.y;

            // 保存初始状态
            this.dragStart = { x, y };
            this.initialRotation = this.watermarkSettings.style.rotation;
            this.initialScale = {
                x: this.watermarkSettings.style.scaleX || 1,
                y: this.watermarkSettings.style.scaleY || 1
            };

            this.canvas.style.cursor = this.getCursorForDragMode(this.dragMode);

            // 阻止文本选择
            e.preventDefault();
        } else {
            this.isWatermarkSelected = false;
            this.updatePreview();
        }
    }

    onMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / this.scale;
        const y = (e.clientY - rect.top) / this.scale;

        // 如果没有拖拽，更新鼠标指针
        if (!this.isDragging) {
            if (this.isPointInWatermark(x, y)) {
                const controlPoint = this.getControlPointAt(x, y);
                this.canvas.style.cursor = controlPoint ?
                    this.getCursorForDragMode(controlPoint.type) : 'move';
            } else {
                this.canvas.style.cursor = 'crosshair';
            }
            return;
        }

        // 执行拖拽操作
        switch (this.dragMode) {
            case 'move':
                this.handleMoveWatermark(x, y);
                break;
            case 'rotate':
                this.handleRotateWatermark(x, y);
                break;
            case 'scale':
                this.handleScaleWatermark(x, y);
                break;
        }

        this.updatePreview();
    }

    // 处理水印移动
    handleMoveWatermark(x, y) {
        const newX = x - this.dragOffset.x;
        const newY = y - this.dragOffset.y;
        this.updatePositionFromCoordinates(newX, newY);
    }

    // 处理水印旋转
    handleRotateWatermark(x, y) {
        const pos = this.calculateWatermarkPosition();
        const startAngle = Math.atan2(this.dragStart.y - pos.y, this.dragStart.x - pos.x);
        const currentAngle = Math.atan2(y - pos.y, x - pos.x);

        const deltaAngle = (currentAngle - startAngle) * (180 / Math.PI);
        const newRotation = this.initialRotation + deltaAngle;

        this.watermarkSettings.style.rotation = Math.round(newRotation);
        this.elements.rotation.value = this.watermarkSettings.style.rotation;
        this.elements.rotationValue.textContent = this.watermarkSettings.style.rotation + '°';
    }

    // 处理水印缩放
    handleScaleWatermark(x, y) {
        const pos = this.calculateWatermarkPosition();
        const startDistance = Math.sqrt(
            Math.pow(this.dragStart.x - pos.x, 2) +
            Math.pow(this.dragStart.y - pos.y, 2)
        );
        const currentDistance = Math.sqrt(
            Math.pow(x - pos.x, 2) +
            Math.pow(y - pos.y, 2)
        );

        const scaleFactor = currentDistance / startDistance;

        this.watermarkSettings.style.scaleX = Math.max(0.1, Math.min(3, this.initialScale.x * scaleFactor));
        this.watermarkSettings.style.scaleY = Math.max(0.1, Math.min(3, this.initialScale.y * scaleFactor));
    }

    // 获取控制点
    getControlPointAt(x, y) {
        const pos = this.calculateWatermarkPosition();
        const controlPoints = this.getWatermarkControlPoints(pos);

        for (const point of controlPoints) {
            const distance = Math.sqrt(Math.pow(x - point.x, 2) + Math.pow(y - point.y, 2));
            if (distance <= 10) { // 10像素的检测范围
                return point;
            }
        }
        return null;
    }

    // 获取水印控制点位置
    getWatermarkControlPoints(pos) {
        const points = [];
        const { width, height } = this.getWatermarkBounds();

        // 旋转控制点
        points.push({
            x: pos.x + width/2 + 20,
            y: pos.y - height/2,
            type: 'rotate'
        });

        // 缩放控制点
        points.push({
            x: pos.x + width/2,
            y: pos.y + height/2,
            type: 'scale'
        });

        return points;
    }

    // 获取水印边界
    getWatermarkBounds() {
        let width = 0, height = 0;

        if (this.watermarkSettings.type === 'text') {
            const settings = this.watermarkSettings.text;
            width = settings.fontSize * settings.content.length * 0.6;
            height = settings.fontSize;
        } else if (this.watermarkImage) {
            const scale = this.watermarkSettings.image.scale / 100;
            width = this.watermarkImage.width * scale;
            height = this.watermarkImage.height * scale;
        }

        return { width, height };
    }

    // 获取拖拽模式对应的鼠标指针
    getCursorForDragMode(mode) {
        switch (mode) {
            case 'move': return 'move';
            case 'rotate': return 'crosshair';
            case 'scale': return 'nw-resize';
            default: return 'default';
        }
    }

    onMouseUp(e) {
        if (this.isDragging) {
            this.isDragging = false;
            this.canvas.style.cursor = 'crosshair';
        }
    }

    onWheel(e) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? 0.9 : 1.1;
        this.scale = Math.max(0.1, Math.min(5, this.scale * delta));
        this.updateCanvasScale();
    }

    isPointInWatermark(x, y) {
        // 简化的碰撞检测
        const pos = this.calculateWatermarkPosition();
        const distance = Math.sqrt((x - pos.x) ** 2 + (y - pos.y) ** 2);
        return distance < 50; // 50像素的检测范围
    }

    updatePositionFromCoordinates(x, y) {
        // 将绝对坐标转换为相对于预设位置的偏移
        const settings = this.watermarkSettings;
        const preset = settings.position.preset;
        let baseX = 0, baseY = 0;

        // 计算预设位置的基础坐标
        switch (preset) {
            case 'top-left':
                baseX = 0; baseY = 0;
                break;
            case 'top-center':
                baseX = this.canvas.width / 2; baseY = 0;
                break;
            case 'top-right':
                baseX = this.canvas.width; baseY = 0;
                break;
            case 'center-left':
                baseX = 0; baseY = this.canvas.height / 2;
                break;
            case 'center':
                baseX = this.canvas.width / 2; baseY = this.canvas.height / 2;
                break;
            case 'center-right':
                baseX = this.canvas.width; baseY = this.canvas.height / 2;
                break;
            case 'bottom-left':
                baseX = 0; baseY = this.canvas.height;
                break;
            case 'bottom-center':
                baseX = this.canvas.width / 2; baseY = this.canvas.height;
                break;
            case 'bottom-right':
                baseX = this.canvas.width; baseY = this.canvas.height;
                break;
        }

        const offsetX = Math.round(x - baseX);
        const offsetY = Math.round(y - baseY);

        this.elements.offsetX.value = offsetX;
        this.elements.offsetY.value = offsetY;
        this.elements.offsetXValue.textContent = offsetX + 'px';
        this.elements.offsetYValue.textContent = offsetY + 'px';
    }

    // 缩放控制
    zoomToFit() {
        if (!this.canvas.width || !this.canvas.height) return;

        const container = this.canvas.parentElement;
        const containerWidth = container.clientWidth - 40;
        const containerHeight = container.clientHeight - 40;

        const scaleX = containerWidth / this.canvas.width;
        const scaleY = containerHeight / this.canvas.height;
        this.scale = Math.min(scaleX, scaleY, 1);

        this.updateCanvasScale();
    }

    zoomTo100() {
        this.scale = 1;
        this.updateCanvasScale();
    }

    updateCanvasScale() {
        this.canvas.style.transform = `scale(${this.scale})`;
        this.elements.zoomLevel.textContent = Math.round(this.scale * 100) + '%';
    }

    // 导出功能
    async selectOutputFolder() {
        const result = await ipcRenderer.invoke('select-export-folder');
        if (!result.canceled && result.filePaths && result.filePaths.length > 0) {
            this.outputPath = result.filePaths[0];
            this.elements.outputPath.textContent = this.outputPath;
        }
    }

    async exportAllImages() {
        if (!this.outputPath) {
            this.showToast('请先选择输出文件夹', 'error');
            return;
        }

        if (this.images.length === 0) {
            this.showToast('没有图片需要导出', 'error');
            return;
        }

        this.showProgressBar();

        for (let i = 0; i < this.images.length; i++) {
            await this.exportImage(i);
            this.updateProgress((i + 1) / this.images.length * 100);
        }

        this.hideProgressBar();
        this.showToast(`成功导出 ${this.images.length} 张图片`, 'success');
    }

    async exportImage(imageIndex) {
        const currentImage = this.images[imageIndex];
        const img = new Image();

        return new Promise((resolve) => {
            img.onload = () => {
                // 创建导出canvas
                const exportCanvas = document.createElement('canvas');
                const exportCtx = exportCanvas.getContext('2d');

                exportCanvas.width = img.width;
                exportCanvas.height = img.height;

                // 绘制原图
                exportCtx.drawImage(img, 0, 0);

                // 绘制水印
                this.drawWatermarkOnCanvas(exportCtx, exportCanvas);

                // 生成文件名
                const fileName = this.generateFileName(currentImage.name);
                const outputPath = path.join(this.outputPath, fileName);

                // 转换为buffer并保存
                const format = this.watermarkSettings.export.format;
                const quality = format === 'jpeg' ? 0.9 : undefined;
                const dataURL = exportCanvas.toDataURL(`image/${format}`, quality);
                const buffer = Buffer.from(dataURL.split(',')[1], 'base64');

                fs.writeFileSync(outputPath, buffer);
                resolve();
            };
            img.src = 'file://' + currentImage.path;
        });
    }

    drawWatermarkOnCanvas(ctx, canvas) {
        const settings = this.watermarkSettings;

        ctx.save();
        ctx.globalAlpha = settings.style.opacity / 100;

        // 计算位置
        const pos = this.calculateWatermarkPositionForCanvas(canvas);

        ctx.translate(pos.x, pos.y);
        ctx.rotate(settings.style.rotation * Math.PI / 180);

        if (settings.type === 'text') {
            this.drawTextWatermark(ctx, settings.text);
        } else if (settings.type === 'image' && this.watermarkImage) {
            this.drawImageWatermark(ctx, settings.image);
        }

        ctx.restore();
    }

    calculateWatermarkPositionForCanvas(canvas) {
        const settings = this.watermarkSettings;
        const preset = settings.position.preset;
        let x = 0, y = 0;

        // 获取水印尺寸
        let watermarkWidth = 0, watermarkHeight = 0;

        if (settings.type === 'text') {
            watermarkWidth = settings.text.fontSize * settings.text.content.length * 0.6;
            watermarkHeight = settings.text.fontSize;
        } else if (this.watermarkImage) {
            const scale = settings.image.scale / 100;
            watermarkWidth = this.watermarkImage.width * scale;
            watermarkHeight = this.watermarkImage.height * scale;
        }

        // 根据预设位置计算坐标
        switch (preset) {
            case 'top-left':
                x = watermarkWidth / 2;
                y = watermarkHeight / 2;
                break;
            case 'top-center':
                x = canvas.width / 2;
                y = watermarkHeight / 2;
                break;
            case 'top-right':
                x = canvas.width - watermarkWidth / 2;
                y = watermarkHeight / 2;
                break;
            case 'center-left':
                x = watermarkWidth / 2;
                y = canvas.height / 2;
                break;
            case 'center':
                x = canvas.width / 2;
                y = canvas.height / 2;
                break;
            case 'center-right':
                x = canvas.width - watermarkWidth / 2;
                y = canvas.height / 2;
                break;
            case 'bottom-left':
                x = watermarkWidth / 2;
                y = canvas.height - watermarkHeight / 2;
                break;
            case 'bottom-center':
                x = canvas.width / 2;
                y = canvas.height - watermarkHeight / 2;
                break;
            case 'bottom-right':
                x = canvas.width - watermarkWidth / 2;
                y = canvas.height - watermarkHeight / 2;
                break;
        }

        x += settings.position.offsetX;
        y += settings.position.offsetY;

        return { x, y };
    }

    generateFileName(originalName) {
        const settings = this.watermarkSettings.export;
        const ext = '.' + settings.format;
        const nameWithoutExt = path.parse(originalName).name;

        switch (settings.namingRule) {
            case 'prefix':
                return settings.namingText + nameWithoutExt + ext;
            case 'suffix':
                return nameWithoutExt + settings.namingText + ext;
            default:
                return nameWithoutExt + ext;
        }
    }

    // 进度条控制
    showProgressBar() {
        this.elements.progressBar.style.display = 'block';
        this.updateProgress(0);
    }

    hideProgressBar() {
        this.elements.progressBar.style.display = 'none';
    }

    updateProgress(percent) {
        this.elements.progressFill.style.width = percent + '%';
        this.elements.progressText.textContent = Math.round(percent) + '%';
    }

    // 模板管理
    async saveTemplate() {
        const name = prompt('请输入模板名称:');
        if (!name) return;

        this.collectSettings();
        const template = {
            name: name,
            settings: JSON.parse(JSON.stringify(this.watermarkSettings))
        };

        this.templates.push(template);
        await this.saveTemplates();
        this.updateTemplateSelect();
        this.showToast('模板保存成功', 'success');
    }

    loadTemplate(templateName) {
        if (!templateName) return;

        const template = this.templates.find(t => t.name === templateName);
        if (!template) return;

        this.watermarkSettings = JSON.parse(JSON.stringify(template.settings));
        this.applySettingsToUI();
        this.updatePreview();
    }

    async deleteTemplate() {
        const selectedTemplate = this.elements.templateSelect.value;
        if (!selectedTemplate) return;

        if (confirm(`确定要删除模板 "${selectedTemplate}" 吗？`)) {
            this.templates = this.templates.filter(t => t.name !== selectedTemplate);
            await this.saveTemplates();
            this.updateTemplateSelect();
            this.showToast('模板删除成功', 'success');
        }
    }

    updateTemplateSelect() {
        const select = this.elements.templateSelect;
        select.innerHTML = '<option value="">选择模板</option>';

        this.templates.forEach(template => {
            const option = document.createElement('option');
            option.value = template.name;
            option.textContent = template.name;
            select.appendChild(option);
        });
    }

    applySettingsToUI() {
        const settings = this.watermarkSettings;

        // 水印类型
        document.querySelector(`input[name="watermark-type"][value="${settings.type}"]`).checked = true;
        this.switchWatermarkType(settings.type);

        // 文本设置
        this.elements.textContent.value = settings.text.content;
        this.elements.fontFamily.value = settings.text.fontFamily;
        this.elements.fontSize.value = settings.text.fontSize;
        this.elements.fontSizeValue.textContent = settings.text.fontSize + 'px';
        this.elements.fontBold.checked = settings.text.bold;
        this.elements.fontItalic.checked = settings.text.italic;
        this.elements.textColor.value = settings.text.color;
        this.elements.textStroke.checked = settings.text.hasStroke;
        this.elements.strokeColor.value = settings.text.strokeColor;
        this.elements.strokeWidth.value = settings.text.strokeWidth;
        this.elements.strokeWidthValue.textContent = settings.text.strokeWidth + 'px';
        this.elements.textShadow.checked = settings.text.hasShadow;
        this.elements.shadowControls.style.display = settings.text.hasShadow ? 'block' : 'none';
        this.elements.shadowColor.value = settings.text.shadowColor;
        this.elements.shadowOffsetX.value = settings.text.shadowOffsetX;
        this.elements.shadowOffsetXValue.textContent = settings.text.shadowOffsetX + 'px';
        this.elements.shadowOffsetY.value = settings.text.shadowOffsetY;
        this.elements.shadowOffsetYValue.textContent = settings.text.shadowOffsetY + 'px';
        this.elements.shadowBlur.value = settings.text.shadowBlur;
        this.elements.shadowBlurValue.textContent = settings.text.shadowBlur + 'px';

        // 图片设置
        this.elements.imageScale.value = settings.image.scale;
        this.elements.imageScaleValue.textContent = settings.image.scale + '%';

        // 位置设置
        this.setPosition(settings.position.preset);
        this.elements.offsetX.value = settings.position.offsetX;
        this.elements.offsetXValue.textContent = settings.position.offsetX + 'px';
        this.elements.offsetY.value = settings.position.offsetY;
        this.elements.offsetYValue.textContent = settings.position.offsetY + 'px';

        // 样式设置
        this.elements.opacity.value = settings.style.opacity;
        this.elements.opacityValue.textContent = settings.style.opacity + '%';
        this.elements.rotation.value = settings.style.rotation;
        this.elements.rotationValue.textContent = settings.style.rotation + '°';

        // 导出设置
        this.elements.outputFormat.value = settings.export.format;
        this.elements.jpegQualityGroup.style.display = settings.export.format === 'jpeg' ? 'block' : 'none';
        this.elements.jpegQuality.value = settings.export.quality;
        this.elements.jpegQualityValue.textContent = settings.export.quality + '%';
        this.elements.resizeMode.value = settings.export.resizeMode;
        this.updateResizeControls(settings.export.resizeMode);
        this.elements.targetWidth.value = settings.export.targetWidth;
        this.elements.targetHeight.value = settings.export.targetHeight;
        this.elements.scalePercentage.value = settings.export.scalePercentage;
        this.elements.scalePercentageValue.textContent = settings.export.scalePercentage + '%';
        this.elements.customWidth.value = settings.export.customWidth;
        this.elements.customHeight.value = settings.export.customHeight;
        this.elements.keepAspectRatio.checked = settings.export.keepAspectRatio;
        this.elements.namingRule.value = settings.export.namingRule;
        this.elements.namingText.value = settings.export.namingText;
        this.elements.namingText.style.display = settings.export.namingRule !== 'original' ? 'block' : 'none';
    }

    // 配置管理
    async saveConfig() {
        this.collectSettings();
        const config = {
            watermarkSettings: this.watermarkSettings,
            outputPath: this.outputPath
        };
        await ipcRenderer.invoke('save-config', config);
    }

    async loadConfig() {
        const result = await ipcRenderer.invoke('load-config');
        if (result.success && result.config) {
            if (result.config.watermarkSettings) {
                this.watermarkSettings = result.config.watermarkSettings;
                this.applySettingsToUI();
            }
            if (result.config.outputPath) {
                this.outputPath = result.config.outputPath;
                this.elements.outputPath.textContent = this.outputPath;
            }
        }
    }

    async saveTemplates() {
        const config = { templates: this.templates };
        await ipcRenderer.invoke('save-config', config);
    }

    async loadTemplates() {
        const result = await ipcRenderer.invoke('load-config');
        if (result.success && result.config && result.config.templates) {
            this.templates = result.config.templates;
            this.updateTemplateSelect();
        }
    }

    // 提示消息
    showToast(message, type = 'info') {
        const toast = document.createElement('div');
        toast.className = `toast ${type} show`;
        toast.textContent = message;

        document.body.appendChild(toast);

        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => document.body.removeChild(toast), 300);
        }, 3000);
    }
}

// 初始化应用
let app;
document.addEventListener('DOMContentLoaded', () => {
    app = new WatermarkApp();
});

// 全局函数供HTML调用
window.app = app;