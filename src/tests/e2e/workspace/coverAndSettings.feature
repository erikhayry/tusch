Feature: Cover and settings

  @REQ-806-1
  Scenario: Cover and settings shows the comic's settings in order
    Given I made a comic from the article "https://example.com/article"
    When I select the cover
    Then the right panel shows "Cover and settings": the cover's "Redraw", "Title", "Image format", "Caption look" with its corner radius and own colour, the same three for speech bubbles, then the read-only facts and "View raw data"

  @REQ-806-2
  Scenario: A look applies at once
    Given I made a comic with 1 panel in the "Anime" style from the article "https://example.com/article"
    When I choose the "Pop art" look for speech bubbles in Cover and settings
    Then panel 1's speech bubbles on the canvas are white ovals, thick border, bold capitals, with no Save step
    And the Reader shows them the same way, also after a reload

  @REQ-806-3
  Scenario: My own colour applies at once
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I give the captions my own colour "#FFB3C6" in Cover and settings
    Then panel 1's captions on the canvas are "#FFB3C6" square boxes with black text and a thick border

  @REQ-806-4
  Scenario: The image format applies at once
    Given I made a comic from the article "https://example.com/article"
    When I choose "Landscape only" as its image format in Cover and settings and reload the page
    Then its image format is "Landscape only"

  @REQ-806-5
  Scenario: Rename a comic in Cover and settings
    Given I made a comic from the article "https://example.com/article"
    When I change "Title" in Cover and settings to "The Lost Map" and press Enter
    Then the left panel and the cover show "The Lost Map", and my library lists it, also after a reload

  @REQ-806-6
  Scenario: Escape puts the title back
    Given I made a comic from the article "https://example.com/article"
    When I type "Draft" in "Title" in Cover and settings and press Escape
    Then "Title" shows the comic's title as it was, and nothing is saved
