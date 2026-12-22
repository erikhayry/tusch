Feature: A panel's settings in the right panel

  With the canvas in the middle, a selected panel's settings are in the right panel, in an order
  learnt once (#801).

  @REQ-801-1
  Scenario: The right panel shows a panel's settings in order
    Given I made a Pages comic from the article "https://example.com/article"
    When I select panel 1 on the canvas
    Then the right panel shows, in this order: "Panel 1 of" the panel count and its heading with "Delete panel", "Redraw", "Captions", "Dialogue", "How the AI described this scene", its setting and "Take out of the comic"

  @REQ-891-1
  Scenario: A panel's settings hold nothing about its page
    Given I made a Pages comic from the article "https://example.com/article"
    When I select panel 1 on the canvas
    Then the right panel has no layout to choose

  @REQ-891-2
  Scenario: "Take out of the comic" says what happens to the panel
    Given I made a Pages comic from the article "https://example.com/article"
    When I select panel 1 on the canvas
    Then "Take out of the comic" says "It waits under the cover, and readers never see it."

  @REQ-801-2
  Scenario: An AI comic's scene is text, not a field
    Given I made a comic from the article "https://example.com/article"
    When I select panel 1 on the canvas
    Then "How the AI described this scene" shows the scene as text I can't edit

  @REQ-801-3
  Scenario: A comic I wrote lets me change the scene
    Given I wrote a comic myself with the character "Mira" and one panel
    When I select the panel on the canvas
    Then "Scene" is a field I can edit, holding what happens in the picture
