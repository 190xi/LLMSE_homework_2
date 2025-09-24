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
                strokeWidth: 2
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
                rotation: 0
            },
            export: {
                format: 'jpeg',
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
            fontSize: document.getElementById('font-size'),
            fontSizeValue: document.getElementById('font-size-value'),
            textColor: document.getElementById('text-color'),
            textStroke: document.getElementById('text-stroke'),
            strokeColor: document.getElementById('stroke-color'),
            strokeWidth: document.getElementById('stroke-width'),
            strokeWidthValue: document.getElementById('stroke-width-value'),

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
        this.elements.fontSize.addEventListener('input', (e) => {
            this.elements.fontSizeValue.textContent = e.target.value + 'px';
            this.updatePreview();
        });
        this.elements.textColor.addEventListener('change', () => this.updatePreview());
        this.elements.textStroke.addEventListener('change', () => this.updatePreview());
        this.elements.strokeColor.addEventListener('change', () => this.updatePreview());
        this.elements.strokeWidth.addEventListener('input', (e) => {
            this.elements.strokeWidthValue.textContent = e.target.value + 'px';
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
        this.elements.namingRule.addEventListener('change', (e) => {
            const showText = e.target.value !== 'original';
            this.elements.namingText.style.display = showText ? 'block' : 'none';
        });
        this.elements.selectOutput.addEventListener('click', () => this.selectOutputFolder());
        this.elements.exportAll.addEventListener('click', () => this.exportAllImages());

        // 缩放控制
        this.elements.zoomFit.addEventListener('click', () => this.zoomToFit());
        this.elements.zoom100.addEventListener('click', () => this.zoomTo100());

        // Canvas事件
        this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
        this.canvas.addEventListener('mouseup', (e) => this.onMouseUp(e));
        this.canvas.addEventListener('wheel', (e) => this.onWheel(e));

        // 模板管理
        this.elements.saveTemplate.addEventListener('click', () => this.saveTemplate());
        this.elements.templateSelect.addEventListener('change', (e) => this.loadTemplate(e.target.value));
        this.elements.deleteTemplate.addEventListener('click', () => this.deleteTemplate());

        // 窗口关闭时保存配置
        window.addEventListener('beforeunload', () => this.saveConfig());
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
        settings.text.color = this.elements.textColor.value;
        settings.text.hasStroke = this.elements.textStroke.checked;
        settings.text.strokeColor = this.elements.strokeColor.value;
        settings.text.strokeWidth = parseInt(this.elements.strokeWidth.value);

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
        const font = `${textSettings.fontSize}px ${textSettings.fontFamily}`;
        ctx.font = font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const text = textSettings.content;

        // 绘制描边
        if (textSettings.hasStroke) {
            ctx.strokeStyle = textSettings.strokeColor;
            ctx.lineWidth = textSettings.strokeWidth;
            ctx.strokeText(text, 0, 0);
        }

        // 绘制文字
        ctx.fillStyle = textSettings.color;
        ctx.fillText(text, 0, 0);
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

    // 鼠标事件处理
    onMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / this.scale;
        const y = (e.clientY - rect.top) / this.scale;

        // 检查是否点击在水印上
        if (this.isPointInWatermark(x, y)) {
            this.isDragging = true;
            const pos = this.calculateWatermarkPosition();
            this.dragOffset.x = x - pos.x;
            this.dragOffset.y = y - pos.y;
            this.canvas.style.cursor = 'move';
        }
    }

    onMouseMove(e) {
        if (!this.isDragging) return;

        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / this.scale;
        const y = (e.clientY - rect.top) / this.scale;

        // 更新水印位置
        const newX = x - this.dragOffset.x;
        const newY = y - this.dragOffset.y;

        // 转换为偏移量
        this.updatePositionFromCoordinates(newX, newY);
        this.updatePreview();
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
        this.elements.textColor.value = settings.text.color;
        this.elements.textStroke.checked = settings.text.hasStroke;
        this.elements.strokeColor.value = settings.text.strokeColor;
        this.elements.strokeWidth.value = settings.text.strokeWidth;
        this.elements.strokeWidthValue.textContent = settings.text.strokeWidth + 'px';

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