from pathlib import Path
import subprocess
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

import pytest
from PIL import Image


COMMAND = Path(__file__).resolve().parents[1] / 'bin' / 'hocr-to-epub-fxl'
NAMESPACES = {'opf': 'http://www.idpf.org/2007/opf', 'dc': 'http://purl.org/dc/elements/1.1/'}


@pytest.fixture
def epub_command(tmp_path):
    hocr = tmp_path / '1.hocr'
    hocr.write_text('''<html xmlns="http://www.w3.org/1999/xhtml"><body>
<div class='ocr_page' id='page_1' title='image "1.png"; bbox 0 0 600 800; ppageno 0'>
  <p class="ocr_par" title="bbox 20 30 180 65">
    <span class="ocr_line" title="bbox 20 30 180 65">
      <span class="ocrx_word" title="bbox 20 30 180 65">Example</span>
    </span>
  </p>
</div></body></html>''', encoding='utf-8')
    Image.new('RGB', (600, 800), 'white').save(tmp_path / '1.png')
    output = tmp_path / 'out.epub'
    return [sys.executable, str(COMMAND), str(hocr), '--jobs', '1', '-o', str(output),
            '--doc-title', 'Example', '--doc-language', 'en', '--doc-modified', '2020-01-01T00:00:00Z'], output


@pytest.mark.parametrize(('flag', 'value', 'expected'), [
    ('--doc-isbn', '0-8044-2957-x', ['urn:isbn:9780804429573', 'urn:isbn:080442957X']),
    ('--doc-isbn', '978-0-8044-2957-3', ['urn:isbn:9780804429573', 'urn:isbn:080442957X']),
    ('--doc-isbn', '9791090636071', ['urn:isbn:9791090636071']),
    ('--doc-identifier', 'https://example.test/record', ['https://example.test/record']),
])
def test_epub_identifiers(epub_command, flag, value, expected):
    command, output = epub_command
    result = subprocess.run(command + [flag, value], capture_output=True, text=True)
    assert result.returncode == 0, result.stderr

    with ZipFile(output) as epub:
        package = ElementTree.fromstring(epub.read('OEBPS/content.opf'))
    identifiers = package.findall('opf:metadata/dc:identifier', NAMESPACES)
    assert [element.text for element in identifiers] == expected
    assert package.get('unique-identifier') == identifiers[0].get('id') == 'bookid'


@pytest.mark.parametrize('value', ['0-8044-2957-1', '9780804429574'])
def test_invalid_isbn_leaves_existing_output_untouched(epub_command, value):
    command, output = epub_command
    output.write_bytes(b'existing file')
    result = subprocess.run(command + ['--doc-isbn', value], capture_output=True, text=True)
    assert result.returncode == 2
    assert 'invalid ISBN check digit' in result.stderr
    assert output.read_bytes() == b'existing file'
