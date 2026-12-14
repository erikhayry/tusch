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

  @REQ-100-1
  Scenario: The panel image form offers character references from other panels
    Given I made a comic from the article "https://example.com/article"
    When I open panel 2
    Then its image form offers no character references
    Given I generated an image for panel 1
    When I open panel 2
    Then a character who speaks in panel 2 is offered as "<name> from panel 1", released, with its head crop as thumbnail
    When I open panel 1
    Then its image form offers no character references
    When I delete panel 1 on the comic's page
    And I open the panel that was panel 2
    Then its image form offers no character references

  @REQ-100-2
  Scenario Outline: Chosen character references are sent to the image model
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I <action>
    Then <sent>

    Examples:
      | action                                                                                               | sent                                                                                    |
      | add panel 2's image with a shared speaker's reference from panel 1 chosen                            | the AI gets that character's full-body crop and no other crop, and the image is saved   |
      | add panel 2's image with no reference chosen                                                         | the AI gets no character crop, and the image is saved                                   |
      | replace panel 2's image, including the current image, with a shared speaker's reference from panel 1 | the AI gets the current image and that character's full-body crop, and the image is new |
