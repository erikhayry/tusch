Feature: Switch a comic between Panels and Pages

  @REQ-898-1
  Scenario: Cover and settings offers Panels and Pages, each with what it means
    Given I made a comic from the article "https://example.com/article"
    When I open its Cover and settings
    Then "Format" offers "Panels" and "Pages", with "Panels" chosen and its line "One portrait image per panel, read one after another. Best on phones."

  @REQ-898-2
  Scenario: Pages to Panels and back brings the pages, layouts and images back as they were
    Given I made a Pages comic with 3 panels from the article "https://example.com/article"
    And panel 1 has an image
    When I choose "Panels" as its format in Cover and settings, then "Pages"
    Then its pages, layouts and images are as they were, and the canvas shows its pages again

  @REQ-898-3
  Scenario: A comic that was always Panels gets a page per panel
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I choose "Pages" as its format in Cover and settings
    Then the canvas shows 3 pages, each holding one panel, in order

  @REQ-898-4
  Scenario: Panels with no landscape say so after a switch to Pages, and nothing is drawn
    Given I made a comic with 2 panels from the article "https://example.com/article"
    And panels 1 and 2 have a portrait image
    When I choose "Pages" as its format in Cover and settings
    Then panels 1 and 2 show "Needs landscape" in the Pages list
    And Cover and settings says 2 panels need a landscape image, that the Reader shows their portrait until then, and offers "Draw all landscapes"
    And no image was made or removed

  @REQ-898-5
  Scenario: Draw all landscapes draws them one after another in the status bar
    Given I made a comic with 2 panels from the article "https://example.com/article"
    And panels 1 and 2 have a portrait image
    And I chose "Pages" as its format in Cover and settings
    When I press "Draw all landscapes" while the AI holds each answer
    Then the status bar says "Landscape 1 of 2" for panel 1, then "Landscape 2 of 2" for panel 2
    And each panel has a landscape image beside the portrait it had, and none needs a landscape any more

  @REQ-898-6
  Scenario: Cancel stops Draw all landscapes
    Given I made a comic with 2 panels from the article "https://example.com/article"
    And panels 1 and 2 have a portrait image
    And I chose "Pages" as its format in Cover and settings
    When I press "Draw all landscapes" while the AI holds each answer, and cancel the first
    Then nothing more is drawn, and both panels still need a landscape image

  @REQ-1080-4
  Scenario: Closing a failure stops Draw all landscapes
    Given I made a comic with 2 panels from the article "https://example.com/article"
    And panels 1 and 2 have a portrait image
    And I chose "Pages" as its format in Cover and settings
    When I press "Draw all landscapes" and the first one fails
    And I choose "Close" in the status bar
    Then nothing more is drawn, and both panels still say "Needs landscape"
