Feature: Undo and redo pages and looks

  @REQ-809-1
  Scenario: Undo a new layout
    Given I made a Pages comic from the article "https://example.com/article"
    When I set page 1's layout to "2 side by side" and press "Undo"
    Then page 1's layout is "1 panel" with its panels as before, also after a reload

  @REQ-809-2
  Scenario: Undo taking a layout's extra panels out of the comic
    Given I made a Pages comic from the article "https://example.com/article"
    And I set page 1's layout to "2 side by side"
    And I moved panel 2 to "Page 1, slot 2"
    When I set page 1's layout to "1 panel" and press "Undo"
    Then page 1 holds both panels again, numbered as before

  @REQ-809-3
  Scenario: Undo moving a panel
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I drag panel 3 on the canvas onto panel 1 and press "Undo"
    Then panels 1 and 3 are back in their slots

  @REQ-809-4
  Scenario: Undo taking a panel out of the comic
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    When I take panel 2 out of the comic and press "Undo"
    Then it is panel 2 in its slot again

  @REQ-809-5
  Scenario: Undo a look and my own colour
    Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
    When I give the captions my own colour "#FFB3C6" in Cover and settings and press "Undo"
    Then panel 1's captions are yellow square boxes with a thick border again

  @REQ-809-6
  Scenario: Undo the image format
    Given I made a Pages comic from the article "https://example.com/article"
    When I choose "Landscape only" as its image format and press "Undo"
    Then its image format is "Portrait and landscape" again, and no image was made or removed

  @REQ-809-7
  Scenario: Images are not undone
    Given I made a Pages comic from the article "https://example.com/article"
    And I changed panel 1's first caption to "The harbour wakes."
    And then I generated an image for panel 1
    When I press "Undo"
    Then panel 1 keeps its new image, its caption is as it was, and "Restore previous" still offers the earlier image
