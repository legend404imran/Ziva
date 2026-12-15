// Applies the saved theme before first paint (dark is the default). Classic script, loaded in <head>.
try{document.documentElement.dataset.theme=localStorage.getItem('zadm_theme')==='light'?'light':'dark'}catch(e){document.documentElement.dataset.theme='dark'}
