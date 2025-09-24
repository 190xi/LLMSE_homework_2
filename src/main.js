const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      enableRemoteModule: true
    },
    // icon: path.join(__dirname, 'assets/icon.png'),
    title: '水印工具'
  });

  mainWindow.loadFile('src/renderer/index.html');

  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

ipcMain.handle('select-images', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: '图片文件', extensions: ['jpg', 'jpeg', 'png', 'bmp', 'tiff', 'tif'] }
    ]
  });
  return result;
});

ipcMain.handle('select-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  return result;
});

ipcMain.handle('select-watermark-image', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [
      { name: '图片文件', extensions: ['png', 'jpg', 'jpeg', 'bmp'] }
    ]
  });
  return result;
});

ipcMain.handle('select-export-folder', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  return result;
});

ipcMain.handle('get-folder-images', async (event, folderPath) => {
  try {
    const files = fs.readdirSync(folderPath);
    const imageExtensions = ['.jpg', '.jpeg', '.png', '.bmp', '.tiff', '.tif'];
    const imageFiles = files
      .filter(file => imageExtensions.includes(path.extname(file).toLowerCase()))
      .map(file => path.join(folderPath, file));
    return imageFiles;
  } catch (error) {
    console.error('Error reading folder:', error);
    return [];
  }
});

ipcMain.handle('save-config', async (event, config) => {
  try {
    const configPath = path.join(app.getPath('userData'), 'watermark-config.json');
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('load-config', async () => {
  try {
    const configPath = path.join(app.getPath('userData'), 'watermark-config.json');
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      return { success: true, config };
    }
    return { success: false, error: 'Config file not found' };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// 图片处理相关的IPC处理
ipcMain.handle('process-image-with-watermark', async (event, imageData) => {
  try {
    const sharp = require('sharp');
    const { imagePath, watermarkSettings, outputPath } = imageData;

    // 使用sharp进行基础图片处理
    const image = sharp(imagePath);
    const metadata = await image.metadata();

    // 如果是文本水印，我们需要在渲染进程中创建水印，然后传递给主进程
    // 这里只是简单的图片复制，实际的水印处理在渲染进程完成
    let outputBuffer;

    if (watermarkSettings.export?.format === 'png') {
      outputBuffer = await image.png().toBuffer();
    } else {
      outputBuffer = await image.jpeg({ quality: 90 }).toBuffer();
    }

    await fs.promises.writeFile(outputPath, outputBuffer);
    return { success: true };

  } catch (error) {
    return { success: false, error: error.message };
  }
});

// 批量处理图片 - 简化版，主要在渲染进程处理
ipcMain.handle('batch-process-images', async (event, batchData) => {
  try {
    const { images, watermarkSettings, outputPath, namingRule, namingText } = batchData;
    const results = [];

    for (let i = 0; i < images.length; i++) {
      const image = images[i];
      const outputFileName = generateOutputFileName(image.name, watermarkSettings.export?.format || 'jpeg', namingRule, namingText);
      const fullOutputPath = path.join(outputPath, outputFileName);

      // 检查输出路径是否与原图路径相同
      if (path.dirname(image.path) === outputPath) {
        results.push({
          success: false,
          fileName: image.name,
          error: '不能覆盖原文件，请选择不同的输出文件夹'
        });
        continue;
      }

      results.push({
        success: true,
        fileName: image.name,
        outputPath: fullOutputPath
      });

      // 发送进度更新
      mainWindow.webContents.send('batch-progress', {
        current: i + 1,
        total: images.length,
        percent: ((i + 1) / images.length) * 100
      });
    }

    return { success: true, results };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// 获取图片元数据
ipcMain.handle('get-image-metadata', async (event, imagePath) => {
  try {
    const sharp = require('sharp');
    const metadata = await sharp(imagePath).metadata();
    const stats = await fs.promises.stat(imagePath);

    return {
      success: true,
      metadata: {
        width: metadata.width,
        height: metadata.height,
        format: metadata.format,
        size: stats.size,
        channels: metadata.channels,
        density: metadata.density
      }
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// 验证输出路径
ipcMain.handle('validate-output-path', async (event, { outputPath, imagePaths }) => {
  try {
    if (!fs.existsSync(outputPath)) {
      return { success: false, error: '输出文件夹不存在' };
    }

    // 检查是否与原图片路径相同
    for (const imagePath of imagePaths) {
      if (path.dirname(imagePath) === outputPath) {
        return {
          success: false,
          error: '输出文件夹不能与原图片文件夹相同，以防覆盖原文件'
        };
      }
    }

    // 检查写入权限
    try {
      const testFile = path.join(outputPath, '.test_write_permission');
      await fs.promises.writeFile(testFile, 'test');
      await fs.promises.unlink(testFile);
    } catch (error) {
      return { success: false, error: '没有写入权限' };
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// 生成输出文件名的辅助函数
function generateOutputFileName(originalName, format, namingRule, namingText) {
  const ext = '.' + format;
  const nameWithoutExt = path.parse(originalName).name;

  switch (namingRule) {
    case 'prefix':
      return (namingText || 'wm_') + nameWithoutExt + ext;
    case 'suffix':
      return nameWithoutExt + (namingText || '_watermarked') + ext;
    default:
      return nameWithoutExt + ext;
  }
}