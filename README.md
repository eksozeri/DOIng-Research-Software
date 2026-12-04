# DOIng-Research-Software

This web application is a static, browser-based tool for finding software mentions in research paper PDFs. By default, it checks for "github.com/" query in the PDF that you upload and returns 100 words before and after. This can be used to match the research software with the DOI of the traditional text-based publications.

## You can also run it locally

Open `index.html` in a browser with an internet connection. PDF.js is loaded from cdnjs to read the PDF; the selected document is processed in the browser and is not uploaded.

## You can fork, and publish on GitHub Pages

1. Push these files to the GitHub repository for your site.
2. In the repository settings, open **Pages** and select the branch and folder containing `index.html`.
3. Open the published Pages URL. The app is static and needs no server or build step.

The app uses PDF.js for in-browser PDF text extraction. Scanned PDFs without selectable text are not OCR-processed.

## Credits

The PDF search workflow is inspired by [PURE_fulltext_analysis](https://github.com/ubvu/PURE_fulltext_analysis), developed by Meron Vermaas from VU University Amsterdam and Ewan Cahen from eScience Centre, which searches full-text research papers in PURE (Elsevier) system for keywords and repository links. This original work uses Python to run in a local machine, while this project is web-based. Since GitHub Pages can’t run Python as a backend (without a server); this app follows its search workflow using PDF.js in the browser instead.

Also see another work inspired by the same idea:
Plomp, E., Andrea, N., Cahen, E. & Martinez, C. (2025). TNW-Tracking. Zenodo. https://doi.org/10.5281/zenodo.15756279 . Retrieved from: https://github.com/EstherPlomp/TNW-Tracking 
