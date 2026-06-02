const fs = require('fs');
const path = require('path');

function findButtonsWithoutOnClick(dir) {
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.tsx'));
  let totalButtons = 0;
  let buttonsWithoutOnClick = 0;
  let missingFiles = [];

  for (const file of files) {
    const content = fs.readFileSync(path.join(dir, file), 'utf-8');
    // regex to match <button ... > tags
    const buttonRegex = /<button[\s\S]*?>/g;
    let match;
    let fileHasMissing = false;
    
    while ((match = buttonRegex.exec(content)) !== null) {
      totalButtons++;
      if (!match[0].includes('onClick') && !match[0].includes('type="submit"')) {
        buttonsWithoutOnClick++;
        fileHasMissing = true;
      }
    }
    if (fileHasMissing) missingFiles.push(file);
  }
  console.log("Total Buttons: ", totalButtons);
  console.log("Buttons missing onClick or submit: ", buttonsWithoutOnClick);
  console.log("Files with missing actions:", missingFiles);
}

findButtonsWithoutOnClick('./src/components');
