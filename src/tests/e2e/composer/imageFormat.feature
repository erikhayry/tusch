Feature: Creating a comic

  @REQ-416-1
  Scenario: The composer asks for the image format, preset to "Portrait only"
    When I open the "Create New Comic" page and open "More options"
    Then it has an "Image format" choice with "Portrait and landscape", "Portrait only" and "Landscape only"
    And "Portrait only" is chosen
    And "Portrait and landscape" says it makes two images per panel, so it takes twice as long and costs twice as much
