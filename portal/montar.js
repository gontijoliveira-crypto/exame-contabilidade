// Monta apps-script/Portal.html: a tela inteira em um arquivo só, para o painel do Apps Script.
// Rodar com: node montar.js   (o teste confere se o arquivo está em dia)
const fs = require('fs');
const path = require('path');
const ler = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

function montar() {
  let html = ler('index.html');
  const trocar = (de, para) => {
    if (!html.includes(de)) throw new Error('Trecho não encontrado em index.html: ' + de);
    html = html.replace(de, () => para);
  };
  const script = (codigo) => '<script>\n' + codigo.replace(/<\/script/gi, '<\\/script') + '\n</script>';
  trocar('<link rel="stylesheet" href="estilo.css">', '<style>\n' + ler('estilo.css') + '\n</style>');
  trocar('<script src="config.js"></script>', script("window.PORTAL_CONFIG = { apiUrl: '', escritorio: 'Exame Contabilidade e Consultoria' };"));
  trocar('<script src="apps-script/Nucleo.js"></script>', script(ler('apps-script/Nucleo.js')));
  trocar('<script src="demo.js"></script>\n', '');
  trocar('<script src="app.js"></script>', script(ler('app.js')));
  return '<!-- Arquivo gerado por portal/montar.js. Não edite aqui: altere os arquivos da pasta portal e rode node montar.js. -->\n' + html;
}

module.exports = { montar };
if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'apps-script', 'Portal.html'), montar());
  console.log('apps-script/Portal.html atualizado.');
}
