Feature: The text on the canvas follows the panel's size

  The canvas is a preview: a small panel's captions and lines shrink with it, so its picture
  shows (#984). The panel's own settings list all of its text.

  @REQ-984-1
  Scenario: A small panel's text is smaller
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    When I open its comic page on a 1280 px wide screen
    Then the text on panel 1, half as wide as its page, and on panel 3, as wide as its page, follows each panel's size
    And panel 3's captions and lines cover less than half of it

  @REQ-984-2
  Scenario: Zooming keeps the text in proportion
    Given I made a comic from the article "https://example.com/article"
    When I open its comic page on a 1280 px wide screen
    Then panel 1's text keeps its share of the panel when I zoom in to 150% and out to 50%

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
    Then panel 1's text takes up the same share of the panel on both, and is never larger than the comic's own text size
