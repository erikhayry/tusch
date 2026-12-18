Feature: Character references in the Generate drawer

  @REQ-100-1
  Scenario: Generate offers character references from other panels
    Given I made a comic from the article "https://example.com/article"
    When I open panel 2 and open Generate
    Then it offers no character references
    Given I generated an image for panel 1
    When I open panel 2 and open Generate
    Then a character who speaks in panel 2 has a reference chip, off, whose menu offers its head crop from panel 1
    When I open panel 1 and open Generate
    Then it offers no character references
    When I delete panel 1
    And I open the panel that was panel 2 and open Generate
    Then it offers no character references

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

  @REQ-323-4
  Scenario Outline: Character references are chips with a choice of crop
    Given I made a comic from the article "https://example.com/article"
    And its first and second panels have an image
    When I open panel 3 and open Generate
    Then <check>

    Examples:
      | check                                                                                                                      |
      | the character who speaks in panels 1, 2 and 3 has one reference chip, off, whose menu offers its crops from panels 1 and 2 |
      | choosing one of those crops shows it on the chip, and choosing "No reference" turns the chip off again                    |
      | adding the image with one of that character's crops chosen sends only that reference                                     |

  @REQ-439-1
  Scenario: A silent character in the panel's image can be chosen as a reference
    Given I made a comic from the article "https://example.com/article"
    And I generated images for panels 1 and 2
    When I open panel 2 and open Generate
    Then a character who is in its image but doesn't speak in it has a reference chip, whose menu offers its crop from panel 1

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
    When I open panel 2 and open Generate
    Then the reference chips follow the order of the comic's characters, whether or not they speak

  @REQ-439-4
  Scenario: A panel without an image still offers only its speakers
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 2
    Then a character who doesn't speak in panel 2 is not offered as a reference

  @REQ-412-1
  Scenario: A chosen reference is named and its look wins
    Given I made a comic from the article "https://example.com/article"
    And its first panel has an image
    When I make the second panel's image with a speaker's reference chosen
    Then the AI is told which character that reference shows
    And it is told to take the character's hair and clothes from the reference, not from the description

  @REQ-354-4
  Scenario: A photo is sent with the current image and a character
    Given I made a comic from the article "https://example.com/article"
    And its first and second panels have an image
    When I open panel 2
    And I include the current image
    And I pick a character from the other panel
    And I attach a PNG photo
    And I generate a new image
    Then the request has the photo, the current image and the character

  @REQ-411-1
  Scenario: Removing a panel image removes its character images
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I remove the image of panel 1
    Then panel 2 no longer offers any character from panel 1 as a reference image
    And the characters on the comic page no longer show images from panel 1
    And those character images are no longer saved in this browser

  @REQ-411-2
  Scenario: Character images kept from a replaced image go too
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    And I generated a new image for panel 1
    When I remove the image of panel 1
    Then panel 2 no longer offers any character from panel 1 as a reference image
    And no character images from either image of panel 1 are saved in this browser

  @REQ-411-3
  Scenario: Character images from other panels stay
    Given I made a comic from the article "https://example.com/article"
    And I generated images for panels 1 and 2
    When I remove the image of panel 1
    Then panel 3 still offers the characters from panel 2 as reference images
    And the characters on the comic page still show their images from panel 2
    And the characters themselves are still in the comic

  @REQ-411-4
  Scenario: The character images stay removed after a reload
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    And I removed the image of panel 1
    When I reload the page
    Then panel 2 no longer offers any character from panel 1 as a reference image
