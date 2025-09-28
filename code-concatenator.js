const fs = require('fs').promises;
const path = require('path');

// Configuration
const CONFIG = {
  // Directory to scan (default: current directory)
  sourceDir: process.argv[2] || '.',
  
  // Output file name
  outputFile: 'concatenated_code.txt',
  
  // File extensions to exclude (add/remove as needed)
  excludeExtensions: [
    // Images
    '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.svg', '.webp', '.ico',
    // Videos
    '.mp4', '.avi', '.mov', '.wmv', '.flv', '.webm', '.mkv',
    // Audio
    '.mp3', '.wav', '.flac', '.aac', '.ogg', '.m4a',
    // Archives
    '.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz',
    // Executables
    '.exe', '.msi', '.dmg', '.app', '.deb', '.rpm',
    // Documents (binary formats)
    '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
    // Fonts
    '.ttf', '.otf', '.woff', '.woff2', '.eot',
    // Compiled/Binary
    '.class', '.pyc', '.pyo', '.o', '.so', '.dll', '.dylib',
    // Database
    '.db', '.sqlite', '.sqlite3',
    // Other binary
    '.bin', '.dat', '.log',
  ],
  
  // Directories to exclude
  excludeDirs: [
    'node_modules',
    '.git',
    '.svn',
    'dist',
    'build',
    'target',
    '__pycache__',
    '.next',
    '.nuxt',
    'vendor',
    'coverage',
    '.nyc_output',
    '.pytest_cache',
    '.vscode',
    '.idea',
    'bin',
    'obj',
    '.mypy_cache',
    '.ruff_cache',
    '.venv',
    '.vscode',
  ],
  
  // Files to exclude
  excludeFiles: [
    '.gitignore',
    '.dockerignore',
    'package-lock.json',
    'yarn.lock',
    'poetry.lock',
    'Pipfile.lock',
    '.DS_Store',
    'Thumbs.db',
  ],
  
  // Maximum file size to include (in bytes) - skip very large files
  maxFileSize: 1024 * 1024, // 1MB
};

async function isDirectory(filePath) {
  try {
    const stats = await fs.stat(filePath);
    return stats.isDirectory();
  } catch {
    return false;
  }
}

async function isTextFile(filePath) {
  try {
    // Read first 1024 bytes to check if it's likely a text file
    const buffer = Buffer.alloc(1024);
    const fileHandle = await fs.open(filePath, 'r');
    const { bytesRead } = await fileHandle.read(buffer, 0, 1024, 0);
    await fileHandle.close();
    
    // Check for null bytes (common in binary files)
    for (let i = 0; i < bytesRead; i++) {
      if (buffer[i] === 0) return false;
    }
    
    return true;
  } catch {
    return false;
  }
}

async function shouldIncludeFile(filePath, fileName) {
  // Check file size
  try {
    const stats = await fs.stat(filePath);
    if (stats.size > CONFIG.maxFileSize) {
      console.log(`Skipping large file: ${filePath} (${Math.round(stats.size / 1024)}KB)`);
      return false;
    }
  } catch {
    return false;
  }
  
  // Check if file is in exclude list
  if (CONFIG.excludeFiles.includes(fileName)) {
    return false;
  }
  
  // Check file extension
  const ext = path.extname(fileName).toLowerCase();
  if (CONFIG.excludeExtensions.includes(ext)) {
    return false;
  }
  
  // Check if it's likely a text file
  if (!(await isTextFile(filePath))) {
    console.log(`Skipping binary file: ${filePath}`);
    return false;
  }
  
  return true;
}

async function getAllFiles(dir, relativeTo = dir) {
  const files = [];
  
  try {
    const items = await fs.readdir(dir);
    
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const relativePath = path.relative(relativeTo, fullPath);
      
      if (await isDirectory(fullPath)) {
        // Skip excluded directories
        if (CONFIG.excludeDirs.includes(item)) {
          console.log(`Skipping directory: ${relativePath}`);
          continue;
        }
        
        // Recursively get files from subdirectory
        const subFiles = await getAllFiles(fullPath, relativeTo);
        files.push(...subFiles);
      } else {
        // Check if we should include this file
        if (await shouldIncludeFile(fullPath, item)) {
          files.push({
            path: fullPath,
            relativePath: relativePath.replace(/\\/g, '/'), // Normalize path separators
          });
        }
      }
    }
  } catch (error) {
    console.error(`Error reading directory ${dir}: ${error.message}`);
  }
  
  return files;
}

async function concatenateFiles() {
  console.log(`Scanning directory: ${CONFIG.sourceDir}`);
  console.log(`Output file: ${CONFIG.outputFile}`);
  console.log('');
  
  const startTime = Date.now();
  
  try {
    // Get all files to process
    const files = await getAllFiles(path.resolve(CONFIG.sourceDir));
    
    if (files.length === 0) {
      console.log('No files found to concatenate!');
      return;
    }
    
    console.log(`Found ${files.length} files to process:`);
    files.forEach(file => console.log(`  ${file.relativePath}`));
    console.log('');
    
    // Sort files by path for consistent output
    files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    
    // Create output content
    let output = `// Code Concatenation\n`;
    output += `// Generated on: ${new Date().toISOString()}\n`;
    output += `// Source directory: ${CONFIG.sourceDir}\n`;
    output += `// Total files: ${files.length}\n\n`;
    output += `${'='.repeat(80)}\n\n`;
    
    for (const file of files) {
      try {
        console.log(`Processing: ${file.relativePath}`);
        
        // Read file content
        const content = await fs.readFile(file.path, 'utf8');
        
        // Add file separator and header
        output += `// ${file.relativePath}\n`;
        output += `${'−'.repeat(40)}\n`;
        output += content;
        
        // Ensure there's a newline at the end
        if (!content.endsWith('\n')) {
          output += '\n';
        }
        
        output += '\n\n';
        
      } catch (error) {
        console.error(`Error reading file ${file.relativePath}: ${error.message}`);
        output += `// ERROR: Could not read ${file.relativePath} - ${error.message}\n\n`;
      }
    }
    
    // Write output file
    await fs.writeFile(CONFIG.outputFile, output, 'utf8');
    
    const endTime = Date.now();
    const duration = endTime - startTime;
    
    console.log('');
    console.log(`✅ Successfully created ${CONFIG.outputFile}`);
    console.log(`📊 Processed ${files.length} files in ${duration}ms`);
    console.log(`📄 Output size: ${Math.round(output.length / 1024)}KB`);
    
  } catch (error) {
    console.error(`❌ Error: ${error.message}`);
    process.exit(1);
  }
}

// Show usage info
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
Code Concatenation Script
========================

Usage: node ${path.basename(__filename)} [directory] [options]

Arguments:
  directory    Directory to scan (default: current directory)

Options:
  --help, -h   Show this help message

Examples:
  node ${path.basename(__filename)}           # Scan current directory
  node ${path.basename(__filename)} ./src     # Scan ./src directory
  node ${path.basename(__filename)} ../project # Scan ../project directory

Configuration:
- Output file: ${CONFIG.outputFile}
- Excluded extensions: ${CONFIG.excludeExtensions.join(', ')}
- Excluded directories: ${CONFIG.excludeDirs.join(', ')}
- Max file size: ${CONFIG.maxFileSize / 1024}KB

The script will create a single file containing all your source code,
with each file prefixed by its path. Perfect for sharing your entire
codebase with AI assistants!
  `);
  process.exit(0);
}

// Run the script
concatenateFiles();