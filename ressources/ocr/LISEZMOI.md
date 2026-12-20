# Données de lecture automatique (OCR) des bordereaux

`fra.traineddata` : modèle de langue française de Tesseract (projet tessdata, licence Apache 2.0),
utilisé par `tesseract.js` côté serveur (`src/lib/bordereaux-ocr.ts`). Il est livré avec l'application
pour que la lecture ne dépende d'aucun service extérieur au moment de l'utilisation.
