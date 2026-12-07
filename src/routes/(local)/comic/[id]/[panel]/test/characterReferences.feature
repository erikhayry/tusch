Feature: Character references on the panel image form

  @REQ-439-1
  Scenario: A silent character in the panel's image can be chosen as a reference
    Given I made a comic from the article "https://example.com/article"
    And I generated images for panels 1 and 2
    When I open panel 2
    Then a character who is in its image but doesn't speak in it is offered as "<name> from panel 1"

  @REQ-439-2
  Scenario: The chosen silent character's reference is sent with the new image
    Given I made a comic from the article "https://example.com/article"
    And I generated images for panels 1 and 2
    When I make a new image for panel 2 with a silent character's reference from panel 1 chosen
    Then the AI gets that character's image from panel 1
    And it is told which character that reference shows

  @REQ-439-3
  Scenario: Silent and speaking characters are listed in the comic's character order
    Given I made a comic from the article "https://example.com/article"
    And I generated images for panels 1 and 2
    When I open panel 2
    Then the "Reference image for <name>" groups follow the order of the comic's characters, whether or not they speak

  @REQ-439-4
  Scenario: A panel without an image still offers only its speakers
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 2
    Then a character who doesn't speak in panel 2 is not offered as a reference
