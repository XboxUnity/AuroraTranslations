/** The text of the "How to translate" dialog. The README says the same. */
export const howToTranslate = `
<div class="help-cards">
  <section class="help-card help-do">
    <h3>Change</h3>
    <p>The words, their order and the punctuation, so that it reads naturally in your language.</p>
    <p>Keep it about as long as the English, since the console has limited space. Try it on a console if you can.</p>
  </section>
  <section class="help-card help-leave">
    <h3>Do not change</h3>
    <ul>
      <li>Placeholders, such as <code>%1$s</code></li>
      <li><code>%%</code>, which shows one % sign</li>
      <li>The number and order of the lines in a list</li>
      <li>Spaces at the start or end of a text</li>
      <li>Names such as Aurora, Xbox 360 and Kinect, and file names such as Main.lua</li>
    </ul>
  </section>
</div>
<div class="help-columns">
<section>
<h3>Placeholders</h3>
<p>Aurora puts a name or a number where a placeholder is.</p>
<dl class="help-example">
  <div><dt>English</dt><dd><code>Scanning <span class="editor-first">%1$s</span>...</code></dd></div>
  <div><dt>Aurora shows</dt><dd>Scanning <span class="editor-first">Halo 3</span>...</dd></div>
</dl>
<table>
  <thead><tr><th scope="col">Translation (Swedish)</th><th scope="col">Right or wrong</th></tr></thead>
  <tbody>
    <tr><td><code>Skannar <span class="editor-first">%1$s</span>...</code></td><td><strong class="help-right">Right</strong></td></tr>
    <tr><td><code>Skannar % 1$s...</code></td><td><strong class="help-wrong">Wrong</strong>: a space inside</td></tr>
    <tr><td><code>Skannar %1$...</code></td><td><strong class="help-wrong">Wrong</strong>: the last letter is missing</td></tr>
    <tr><td><code>Skannar...</code></td><td><strong class="help-wrong">Wrong</strong>: the name is gone</td></tr>
  </tbody>
</table>
</section>
<section>
<h3 id="editor-moving">Moving placeholders</h3>
<p>The number says which value goes there. Move the whole placeholder, and keep its number. Here <code class="editor-first">%1$s</code> is the skin, <span class="editor-first">Blue Glow</span>, and <code class="editor-second">%2$s</code> is who made it, <span class="editor-second">Anna</span>.</p>
<table class="editor-moving" aria-labelledby="editor-moving">
  <thead><tr><th scope="col">Text</th><th scope="col">Aurora shows</th><th scope="col">Right or wrong</th></tr></thead>
  <tbody>
    <tr><td><code>Delete <span class="editor-first">%1$s</span> by <span class="editor-second">%2$s</span>?</code></td><td>Delete <span class="editor-first">Blue Glow</span> by <span class="editor-second">Anna</span>?</td><td>The English</td></tr>
    <tr><td><code>By <span class="editor-second">%2$s</span>: delete <span class="editor-first">%1$s</span>?</code></td><td>By <span class="editor-second">Anna</span>: delete <span class="editor-first">Blue Glow</span>?</td><td><strong class="help-right">Right</strong>: moved, with their numbers</td></tr>
    <tr><td><code>By <span class="editor-first">%1$s</span>: delete <span class="editor-second">%2$s</span>?</code></td><td>By <span class="editor-first">Blue Glow</span>: delete <span class="editor-second">Anna</span>?</td><td><strong class="help-wrong">Wrong</strong>: the numbers were changed to follow the new order</td></tr>
  </tbody>
</table>
</section>
</div>
<div class="help-cards">
  <section class="help-card">
    <h3>The same in your language</h3>
    <p>A text such as OK can be marked finished as it is. The box in the check mark column marks one text, and "Same for all" marks every unchanged text with the same English.</p>
  </section>
  <section class="help-card">
    <h3>If you are unsure</h3>
    <p>Leave the text in English and do not mark it finished. Aurora then shows the English.</p>
    <p>Have an old translation? "More" has "Upgrade to Aurora".</p>
  </section>
</div>
`;
