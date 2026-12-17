Feature: Comic details

  @REQ-103-1
  Scenario: The image format is a Comic details choice I can change at any time
    Given I made a comic from the article "https://example.com/article"
    When I open its Comic details
    Then it offers "Image format": "Portrait and landscape", "Portrait only" or "Landscape only"
    When I save "Landscape only" as its image format and reload the page
    Then its image format is "Landscape only"
    When I save "Portrait only" as its image format and reload the page
    Then its image format is "Portrait only"
