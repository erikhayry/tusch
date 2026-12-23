Feature: The text on the canvas follows the panel's size

  The canvas is a preview: a small panel's captions and lines shrink with it, so its picture
  shows (#984). The panel's own settings list all of its text.

  @REQ-984-1
  Scenario: A small panel's text is smaller
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    When I open its comic page on a 1280 px wide screen
    Then panel 1's captions and lines take up the same share of its width as panel 3's, which is as wide as its page
    And panel 3's text is as large as the comic's own text size

  @REQ-984-2
  Scenario: Zooming keeps the text in proportion
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen
    Then panel 1's text keeps its share of the panel's width when I zoom in to 150% and out to 50%

  @REQ-984-3
  Scenario: Editing a small box shows its text at a readable size
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen
    And I press panel 1's first caption on the canvas
    Then the field shows its text at the size of the app's other fields, larger than the caption was

  @REQ-984-4
  Scenario: The text follows the panel's size on a phone
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen and then on a phone
    Then panel 1's text takes up the same share of its width on both, and is never larger than the comic's own text size
