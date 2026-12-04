(() => {
  const form = document.getElementById('search-form');
  const fileInput = document.getElementById('pdf-file');
  const dropZone = document.getElementById('drop-zone');
  const fileName = document.getElementById('file-name');
  const queryInput = document.getElementById('search-query');
  const searchButton = document.getElementById('search-button');
  const status = document.getElementById('status');
  const results = document.getElementById('results');

  if (!form || !fileInput || !dropZone || !fileName || !queryInput || !searchButton || !status || !results) {
    return;
  }

  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  function setStatus(message, kind) {
    status.textContent = message;
    status.className = kind ? `status ${kind}` : 'status';
  }

  function showSelectedFile(file) {
    if (!file) {
      fileName.innerHTML = 'Drop a PDF here or <span>browse files</span>';
      dropZone.classList.remove('has-file');
      return;
    }

    fileName.textContent = file.name;
    dropZone.classList.add('has-file');
    setStatus('', '');
    results.replaceChildren();
  }

  function isPdf(file) {
    return file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (file && !isPdf(file)) {
      fileInput.value = '';
      showSelectedFile(null);
      setStatus('Choose a PDF file to continue.', 'error');
      return;
    }
    showSelectedFile(file);
  });

  dropZone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      fileInput.click();
    }
  });

  dropZone.addEventListener('dragover', (event) => {
    event.preventDefault();
    dropZone.classList.add('is-dragging');
  });

  dropZone.addEventListener('dragleave', (event) => {
    if (!dropZone.contains(event.relatedTarget)) {
      dropZone.classList.remove('is-dragging');
    }
  });

  dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    dropZone.classList.remove('is-dragging');
    const file = event.dataTransfer && event.dataTransfer.files[0];
    if (!file) return;
    if (!isPdf(file)) {
      setStatus('Choose a PDF file to continue.', 'error');
      return;
    }

    const transfer = new DataTransfer();
    transfer.items.add(file);
    fileInput.files = transfer.files;
    showSelectedFile(file);
  });

  function pageTextFromItems(items) {
    let text = '';
    let previous = null;

    for (const item of items) {
      if (!item.str) continue;

      const transform = item.transform || [0, 0, 0, 0, 0, 0];
      const x = transform[4];
      const y = transform[5];
      const fontSize = Math.hypot(transform[0], transform[1]) || item.height || 10;

      if (previous) {
        const lineThreshold = Math.max(previous.fontSize, fontSize) * 0.45;
        const sameLine = Math.abs(y - previous.y) <= lineThreshold;
        if (!sameLine) {
          text += '\n';
        } else if (item.hasEOL) {
          text += '\n';
        } else if (x - previous.endX > Math.max(previous.fontSize, fontSize) * 0.2) {
          text += ' ';
        }
      }

      text += item.str;
      if (item.hasEOL) text += '\n';
      previous = {
        x,
        y,
        endX: x + (item.width || 0),
        fontSize
      };
    }

    return text.replace(/[ \t]+\n/g, '\n').trim();
  }

  async function extractPdfText(file) {
    if (!window.pdfjsLib) {
      throw new Error('The PDF reader could not be loaded. Check your internet connection and try again.');
    }

    const data = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data }).promise;
    const pages = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      setStatus(`Reading page ${pageNumber} of ${pdf.numPages}…`, 'working');
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(pageTextFromItems(content.items));
    }

    return { text: pages.join('\n\n'), pageStarts: getPageStarts(pages), pageCount: pdf.numPages };
  }

  function getPageStarts(pages) {
    const starts = [];
    let offset = 0;
    pages.forEach((page, index) => {
      starts.push(offset);
      offset += page.length + (index < pages.length - 1 ? 2 : 0);
    });
    return starts;
  }

  function findMatches(text, query) {
    const source = text.toLocaleLowerCase();
    const needle = query.toLocaleLowerCase();
    const matches = [];
    let fromIndex = 0;

    while (fromIndex <= source.length - needle.length) {
      const index = source.indexOf(needle, fromIndex);
      if (index === -1) break;
      matches.push({ start: index, end: index + needle.length });
      fromIndex = index + Math.max(needle.length, 1);
    }
    return matches;
  }

  function getWordTokens(text) {
    const tokens = [];
    const expression = /\S+/g;
    let match;
    while ((match = expression.exec(text)) !== null) {
      tokens.push({ start: match.index, end: match.index + match[0].length });
    }
    return tokens;
  }

  function pageForOffset(offset, pageStarts) {
    let pageIndex = 0;
    for (let index = 1; index < pageStarts.length; index += 1) {
      if (pageStarts[index] > offset) break;
      pageIndex = index;
    }
    return pageIndex + 1;
  }

  function buildExcerpt(text, match, tokens) {
    const firstToken = tokens.findIndex((token) => token.end > match.start);
    let lastToken = firstToken;
    while (lastToken + 1 < tokens.length && tokens[lastToken + 1].start < match.end) {
      lastToken += 1;
    }

    const firstContextToken = Math.max(0, firstToken - 100);
    const lastContextToken = Math.min(tokens.length - 1, lastToken + 100);
    const start = tokens[firstContextToken].start;
    const end = tokens[lastContextToken].end;

    return {
      start,
      end,
      matchStart: match.start,
      matchEnd: match.end,
      beforeOmitted: firstContextToken > 0,
      afterOmitted: lastContextToken < tokens.length - 1
    };
  }

  function appendExcerpt(container, text, excerpt) {
    if (excerpt.beforeOmitted) container.append(document.createTextNode('… '));
    container.append(document.createTextNode(text.slice(excerpt.start, excerpt.matchStart)));

    const mark = document.createElement('mark');
    mark.textContent = text.slice(excerpt.matchStart, excerpt.matchEnd);
    container.append(mark);

    container.append(document.createTextNode(text.slice(excerpt.matchEnd, excerpt.end)));
    if (excerpt.afterOmitted) container.append(document.createTextNode(' …'));
  }

  function renderResults(text, matches, pageStarts) {
    results.replaceChildren();

    if (!matches.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = '<span class="empty-icon" aria-hidden="true">⌕</span><h3>No mentions found</h3><p>We couldn’t find that exact text in the PDF. Try another search term or check whether the PDF contains selectable text.</p>';
      results.append(empty);
      return;
    }

    const heading = document.createElement('div');
    heading.className = 'results-heading';
    const count = document.createElement('h3');
    count.textContent = `${matches.length} ${matches.length === 1 ? 'mention' : 'mentions'} found`;
    const detail = document.createElement('span');
    detail.textContent = '100 words of context on each side';
    heading.append(count, detail);
    results.append(heading);

    const tokens = getWordTokens(text);
    const list = document.createElement('ol');
    list.className = 'result-list';

    matches.forEach((match) => {
      const excerpt = buildExcerpt(text, match, tokens);
      const item = document.createElement('li');
      item.className = 'result-card';
      const meta = document.createElement('div');
      meta.className = 'result-meta';
      const page = document.createElement('span');
      page.className = 'page-label';
      page.textContent = `PAGE ${pageForOffset(match.start, pageStarts)}`;
      const marker = document.createElement('span');
      marker.className = 'match-marker';
      marker.textContent = 'MATCH';
      meta.append(page, marker);

      const snippet = document.createElement('p');
      snippet.className = 'result-excerpt';
      appendExcerpt(snippet, text, excerpt);
      item.append(meta, snippet);
      list.append(item);
    });

    results.append(list);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const file = fileInput.files && fileInput.files[0];
    const query = queryInput.value.trim();

    results.replaceChildren();
    if (!file || !isPdf(file)) {
      setStatus('Add a PDF before starting your search.', 'error');
      return;
    }
    if (!query) {
      setStatus('Enter a search term to find in the PDF.', 'error');
      queryInput.focus();
      return;
    }

    searchButton.disabled = true;
    searchButton.classList.add('is-loading');
    setStatus('Preparing your PDF…', 'working');
    try {
      const documentText = await extractPdfText(file);
      const matches = findMatches(documentText.text, query);
      renderResults(documentText.text, matches, documentText.pageStarts);

      if (!documentText.text.trim()) {
        setStatus('No selectable text was found. This may be a scanned PDF; OCR is not supported.', 'error');
      } else {
        setStatus(
          matches.length
            ? `Search complete — ${matches.length} ${matches.length === 1 ? 'match' : 'matches'} across ${documentText.pageCount} pages.`
            : `Search complete — no matches across ${documentText.pageCount} pages.`,
          matches.length ? 'success' : 'working'
        );
      }
    } catch (error) {
      console.error('Unable to search PDF:', error);
      setStatus(error && error.name === 'PasswordException'
        ? 'This PDF is password-protected and cannot be read.'
        : `We couldn’t read this PDF. ${error && error.message ? error.message : 'Please try another file.'}`, 'error');
    } finally {
      searchButton.disabled = false;
      searchButton.classList.remove('is-loading');
    }
  });
})();
