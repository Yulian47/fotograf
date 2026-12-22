<?php
header('Cache-Control: no-store');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'self'; img-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Edit site</title>
  <link rel="icon" href="../favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="admin.css?v=2">
  <script src="admin.js?v=1" defer></script>
</head>
<body>
  <noscript><p class="gate">Turn on JavaScript to edit the site.</p></noscript>

  <form class="gate" id="setup" hidden>
    <h1>Create a password</h1>
    <p>Open the file <code>content/setup-code.php</code> in your hosting file manager and copy the code from its second line.</p>
    <label>Setup code <input name="code" required autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
    <label>New password <input name="password" type="password" required minlength="10" autocomplete="new-password"><small>At least 10 characters</small></label>
    <button class="main">Create password</button>
    <p class="error" role="alert"></p>
  </form>

  <form class="gate" id="login" hidden>
    <h1>Edit site</h1>
    <label>Password <input name="password" type="password" required autocomplete="current-password"></label>
    <button class="main">Sign in</button>
    <p class="error" role="alert"></p>
  </form>

  <div id="edit" hidden>
    <header class="bar">
      <p id="status" role="status">All changes saved</p>
      <a href="../" target="_blank" rel="noopener">View site</a>
      <button class="main" id="save" type="button" disabled>Save</button>
    </header>

    <main>
      <nav class="tabs" aria-label="Sections">
        <a href="#photos">Photos</a><a href="#about">About</a><a href="#prices">Prices</a><a href="#contact">Contact</a><a href="#account">Password</a>
      </nav>

      <section id="photos">
        <h2>Photos <span id="count"></span></h2>
        <p>Each theme opens as a catalogue on the Work page, and its first photo is the cover there.</p>
        <label class="add main">Add photos<input id="add" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
        <ol id="photo-list"></ol>
        <datalist id="themes"></datalist>
      </section>

      <section id="about">
        <h2>About</h2>
        <label>Heading at the top <input data-field="title" maxlength="60"><small>The logo takes the place of the first capital O.</small></label>
        <label>Location in the top right corner <input data-field="place" maxlength="40"></label>
        <label>Copyright holder <input data-field="rights" maxlength="60"><small>Shown at the bottom left. If empty, the heading is used</small></label>
        <label>Name <input data-field="name" maxlength="80"><small>For Google, social networks and the portrait</small></label>
        <label>Text <textarea data-field="about" rows="6" maxlength="3000"></textarea></label>
        <label>Description for Google and social networks <textarea data-field="description" rows="2" maxlength="300"></textarea><small>What you photograph and where, for example: portraits and weddings, photographer in Oslo</small></label>
        <div class="portrait">
          <img alt="Portrait" hidden>
          <label class="add">Choose portrait<input id="portrait" type="file" accept="image/jpeg,image/png,image/webp"></label>
          <button type="button" id="no-portrait">Remove portrait</button>
        </div>
      </section>

      <section id="prices">
        <h2>Prices</h2>
        <p>If you sell to private customers in Norway, show the price including MVA. Without any rows, Prices disappears from the menu.</p>
        <ol id="price-list"></ol>
        <button type="button" id="add-price">Add a price</button>
        <label>Note under the prices <input data-field="note" maxlength="200"></label>
      </section>

      <section id="contact">
        <h2>Contact</h2>
        <p>Empty fields are not shown on the site.</p>
        <label>Email <input data-field="contact.email" type="email" maxlength="120"><small>Requests from the form on the Contact page arrive here. Without an address there is no form</small></label>
        <label>Phone <input data-field="contact.phone" type="tel" maxlength="120"></label>
        <label>Instagram <input data-field="contact.instagram" maxlength="120" autocapitalize="none" spellcheck="false"><small>Your user name or a link to your profile</small></label>
        <label>City and country <input data-field="contact.city" maxlength="120"></label>
        <label>Facebook <input data-field="social.facebook" maxlength="200" inputmode="url" autocapitalize="none" spellcheck="false"><small>The full link. Shown on the About page together with Instagram and LinkedIn</small></label>
        <label>LinkedIn <input data-field="social.linkedin" maxlength="200" inputmode="url" autocapitalize="none" spellcheck="false"></label>
      </section>

      <section id="account">
        <h2>Password</h2>
        <form id="password">
          <label>Current password <input name="old" type="password" required autocomplete="current-password"></label>
          <label>New password <input name="password" type="password" required minlength="10" autocomplete="new-password"><small>At least 10 characters</small></label>
          <button>Change password</button>
          <p class="error" role="alert"></p>
        </form>
        <button type="button" id="logout">Sign out</button>
      </section>
    </main>
  </div>

  <dialog id="again">
    <form>
      <h2>Sign in again</h2>
      <p>Your changes are still here.</p>
      <label>Password <input name="password" type="password" required autocomplete="current-password"></label>
      <button class="main">Sign in</button>
      <p class="error" role="alert"></p>
    </form>
  </dialog>

  <template id="photo">
    <li>
      <img alt="">
      <div>
        <label>Caption <input data-key="place" maxlength="120" placeholder="Beacon Street"></label>
        <label>Theme <input data-key="theme" list="themes" maxlength="40" placeholder="City"></label>
        <label>What is in the photo <input data-key="alt" maxlength="200" placeholder="Low sun over brick roofs"><small>For Google and blind visitors</small></label>
        <div class="row">
          <label>Position <select></select></label>
          <label class="add">Replace<input type="file" accept="image/jpeg,image/png,image/webp"></label>
          <button type="button" class="remove">Delete</button>
        </div>
      </div>
    </li>
  </template>
  <template id="price">
    <li>
      <label>Type of shoot <input data-key="title" maxlength="80"></label>
      <label>Price <input data-key="price" maxlength="40" placeholder="from 3 500 kr"></label>
      <label>What is included, when photos are ready <textarea data-key="text" rows="2" maxlength="400"></textarea></label>
      <button type="button" class="remove">Delete</button>
    </li>
  </template>
</body>
</html>
